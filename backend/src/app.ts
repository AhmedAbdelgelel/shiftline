import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { STATUS_CODES } from 'node:http';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { z } from 'zod';
import { clockIn, clockOut, defaultRule, endBreak, forceClose, review, startBreak, viewEntries } from './attendance';
import {
  ensure,
  Failure,
  type Auth,
  type Database,
  type Identity,
  type Session,
  type Shift,
  type Storage,
  type Tx,
} from './model';
import { reportFilename, summary, toCsv } from './reports';
import { cairoDay, conflict, inRange, periodBounds } from './time';

const emptySchema = z.object({}).strict();
const uuidSchema = z.string().uuid('Invalid record ID format');
const idParamsSchema = z.object({ id: uuidSchema }).strict();

const daySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format')
  .refine((value) => {
    const date = new Date(value);
    return !Number.isNaN(+date) && date.toISOString().slice(0, 10) === value;
  }, 'Invalid calendar date');

const requiredTextSchema = z
  .string()
  .trim()
  .min(1, 'This field is required')
  .max(120, 'Value must be 120 characters or fewer');

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Please enter a valid email address')
  .max(254, 'Email address must be 254 characters or fewer');

const loginPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be 128 characters or fewer');

const registerPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(64, 'Password must be 64 characters or fewer')
  .superRefine((value, ctx) => {
    if (!/[A-Z]/.test(value)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Password must include an uppercase letter' });
    }
    if (!/[a-z]/.test(value)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Password must include a lowercase letter' });
    }
    if (!/\d/.test(value)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Password must include a number' });
    }
    if (!/[^A-Za-z0-9]/.test(value)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Password must include a special character (e.g. !@#$)',
      });
    }
  });

const instantSchema = z
  .string()
  .datetime({ offset: true, message: 'Timestamp must include date, time, and timezone offset' })
  .transform((value) => new Date(value).toISOString());

const dateRangeShape = { from: daySchema.optional(), to: daySchema.optional() };

const pagingShape = {
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
};

const shiftFieldsSchema = z
  .object({
    user_id: uuidSchema,
    planned_start: instantSchema,
    planned_end: instantSchema,
    location: requiredTextSchema,
  })
  .strict();

const reportQuerySchema = z
  .object({
    date: daySchema.optional(),
    period: z.enum(['day', 'week', 'month']).default('week'),
    employeeId: uuidSchema.optional(),
    includePending: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  })
  .strict();

const fieldNames: Record<string, string> = {
  name: 'Full name',
  email: 'Email',
  password: 'Password',
  user_id: 'Employee',
  location: 'Location',
  planned_start: 'Shift start time',
  planned_end: 'Shift end time',
  clock_in: 'Clock-in time',
  clock_out: 'Clock-out time',
  correction_note: 'Correction reason',
  from: 'Start date',
  to: 'End date',
  date: 'Date',
  period: 'Report period',
  status: 'Status',
  employeeId: 'Employee ID',
  id: 'Record ID',
  page: 'Page number',
  limit: 'Page size',
  week: 'Week date',
};

function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      if (issue.code === 'unrecognized_keys') {
        return `Unexpected field in request: ${issue.keys.join(', ')}`;
      }
      const field = issue.path.length ? fieldNames[String(issue.path[0])] ?? String(issue.path[0]) : '';
      if (issue.message === 'Required') {
        return field ? `${field} is required` : 'Missing required value';
      }
      if (field && !issue.message.toLowerCase().startsWith(field.toLowerCase())) {
        return `${field}: ${issue.message}`;
      }
      return issue.message;
    })
    .join('. ');
}

function mapPostgresError(
  error: Error & { statusCode?: number; code?: string; constraint?: string },
): { status: number; message: string } | null {
  if (error.code === '23505') {
    if (error.constraint === 'single_open_entry') {
      return { status: 409, message: 'A time entry is already open' };
    }
    if (error.constraint === 'single_open_break') {
      return { status: 409, message: 'A break is already open' };
    }
    return { status: 409, message: 'Conflicting change — matching record already exists' };
  }
  if (error.code === '23P01') {
    if (error.constraint?.includes('breaks')) {
      return { status: 409, message: 'Break overlaps an existing break' };
    }
    return { status: 409, message: 'Shift overlaps another scheduled shift' };
  }
  if (error.code === '23514') {
    return { status: 400, message: 'Submitted values violate time or range constraints' };
  }
  if (error.code === '23503') {
    return { status: 404, message: 'Referenced employee or record was not found' };
  }
  if (error.code === '22P02') {
    return { status: 400, message: 'Invalid identifier format' };
  }
  return null;
}

type AppDeps = {
  db: Database;
  auth: Auth;
  storage: Storage;
  now?: () => string;
  origin?: string;
};

type ListQuery = {
  employeeId?: string;
  from?: string;
  to?: string;
  date?: string;
  status?: string;
  page: number;
  limit: number;
};

export function buildApp({ db, auth, storage, now = () => new Date().toISOString(), origin }: AppDeps) {
  const app = Fastify({ logger: false, bodyLimit: 65536, trustProxy: true });
  const authAttempts = new Map<string, { count: number; resetAt: number }>();
  const pendingRefreshes = new Map<string, Promise<Session>>();
  const recentRefreshes = new Map<string, { session: Session; until: number }>();
  const idempotencyCache = new Map<string, { bodyHash: string; response: unknown; expiresAt: number }>();
  const sseSubscribers = new Set<(payload: string) => void>();
  const allowedOrigins = origin?.split(',').map((item) => item.trim()).filter(Boolean) ?? [];
  const REFRESH_MAX_AGE = 60 * 60 * 24 * 30;
  const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
  const IDEMPOTENCY_MAX_ENTRIES = 5000;

  function emitLiveEvent(event: {
    table: 'time_entries' | 'breaks';
    eventType: 'INSERT' | 'UPDATE';
    userId?: string;
    entryId?: string;
  }) {
    if (!sseSubscribers.size) return;
    const frame = `data: ${JSON.stringify({ ...event, timestamp: now() })}\n\n`;
    for (const send of sseSubscribers) {
      send(frame);
    }
  }

  function hashPayload(value: unknown): string {
    return createHash('sha256').update(JSON.stringify(value ?? {})).digest('hex');
  }

  function readIdempotencyKey(request: FastifyRequest): string | undefined {
    const raw = request.headers['idempotency-key'];
    const key = typeof raw === 'string' ? raw.trim() : '';
    if (!key) return undefined;
    ensure(key.length <= 128, 400, 'Idempotency-Key header must be 128 characters or fewer.');
    return key;
  }

  function cookieNames(request: FastifyRequest) {
    return request.headers['x-auth-scope'] === 'admin'
      ? {
          session: 'shiftline_admin_session',
          refresh: 'shiftline_admin_refresh',
          csrf: 'shiftline_admin_csrf',
        }
      : { session: 'shiftline_session', refresh: 'shiftline_refresh', csrf: 'shiftline_csrf' };
  }

  function parseCookies(header?: string): Record<string, string> {
    const out: Record<string, string> = {};
    if (!header) {
      return out;
    }
    for (const part of header.split(';')) {
      const idx = part.indexOf('=');
      if (idx <= 0) {
        continue;
      }
      const key = part.slice(0, idx).trim();
      const raw = part.slice(idx + 1).trim();
      try {
        out[key] = decodeURIComponent(raw);
      } catch {
        out[key] = raw;
      }
    }
    return out;
  }

  function isSecureRequest(request: FastifyRequest): boolean {
    const forwarded = request.headers['x-forwarded-proto'];
    const proto = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0]?.trim();
    return request.protocol === 'https' || proto === 'https' || process.env.NODE_ENV === 'production';
  }

  function formatCookie(name: string, value: string, maxAge: number, httpOnly: boolean, secure: boolean): string {
    return `${name}=${encodeURIComponent(value)}; Path=/; SameSite=Lax; Max-Age=${maxAge}${httpOnly ? '; HttpOnly' : ''}${secure ? '; Secure' : ''}`;
  }

  function readJwtExp(token: string): number | undefined {
    const part = token.split('.')[1];
    if (!part) {
      return undefined;
    }
    try {
      const parsed = JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as { exp?: unknown };
      return typeof parsed.exp === 'number' && Number.isFinite(parsed.exp) ? parsed.exp : undefined;
    } catch {
      return undefined;
    }
  }

  function setAuthCookies(
    request: FastifyRequest,
    reply: FastifyReply,
    accessToken: string,
    expiresAt: number,
    refreshToken?: string,
    existingCsrf?: string,
  ): string {
    const names = cookieNames(request);
    const secure = isSecureRequest(request);
    const maxAge = Math.max(60, Math.floor(expiresAt - Date.now() / 1000));
    const csrf = existingCsrf && existingCsrf.length > 0 ? existingCsrf : randomBytes(32).toString('hex');
    const cookiesToSet = [formatCookie(names.session, accessToken, maxAge, true, secure)];
    if (refreshToken) {
      cookiesToSet.push(formatCookie(names.refresh, refreshToken, REFRESH_MAX_AGE, true, secure));
    }
    cookiesToSet.push(formatCookie(names.csrf, csrf, REFRESH_MAX_AGE, false, secure));
    reply.header('Set-Cookie', cookiesToSet);
    reply.header('X-CSRF-Token', csrf);
    return csrf;
  }

  function clearAuthCookies(request: FastifyRequest, reply: FastifyReply) {
    const names = cookieNames(request);
    const secure = isSecureRequest(request);
    reply.header('Set-Cookie', [
      formatCookie(names.session, '', 0, true, secure),
      formatCookie(names.refresh, '', 0, true, secure),
      formatCookie(names.csrf, '', 0, false, secure),
    ]);
  }

  async function rotateSession(refreshToken: string): Promise<Session> {
    const nowMs = Date.now();
    for (const [key, entry] of recentRefreshes) {
      if (entry.until <= nowMs) {
        recentRefreshes.delete(key);
      }
    }
    const cached = recentRefreshes.get(refreshToken);
    if (cached) {
      return cached.session;
    }
    const existing = pendingRefreshes.get(refreshToken);
    if (existing) {
      return existing;
    }
    const job = auth
      .refresh(refreshToken)
      .then((rotated) => {
        recentRefreshes.set(refreshToken, { session: rotated, until: Date.now() + 10000 });
        return rotated;
      })
      .finally(() => {
        pendingRefreshes.delete(refreshToken);
      });
    pendingRefreshes.set(refreshToken, job);
    return job;
  }

  function verifyCsrf(request: FastifyRequest) {
    const incomingOrigin = request.headers.origin;
    if (incomingOrigin) {
      const selfOrigin = request.headers.host ? `${request.protocol}://${request.headers.host}` : '';
      ensure(
        allowedOrigins.includes(incomingOrigin) || (selfOrigin !== '' && incomingOrigin === selfOrigin),
        403,
        'Cross-site request blocked.',
      );
    }
    const names = cookieNames(request);
    const cookies = parseCookies(request.headers.cookie);
    const csrfCookie = cookies[names.csrf] ?? '';
    const csrfHeader = typeof request.headers['x-csrf-token'] === 'string' ? request.headers['x-csrf-token'] : '';
    const valid =
      csrfCookie.length > 0 &&
      csrfHeader.length > 0 &&
      Buffer.byteLength(csrfCookie) === Buffer.byteLength(csrfHeader) &&
      timingSafeEqual(Buffer.from(csrfCookie), Buffer.from(csrfHeader));
    ensure(valid, 403, 'Invalid or missing CSRF token. Refresh the page and try again.');
  }

  function checkRateLimit(bucket: string, ip: string, maxAttempts: number) {
    const nowMs = Date.now();
    const key = `${bucket}:${ip}`;
    const current = authAttempts.get(key);
    if (!current || current.resetAt <= nowMs) {
      authAttempts.set(key, { count: 1, resetAt: nowMs + 60000 });
      return;
    }
    if (current.count >= maxAttempts) {
      throw new Failure(429, 'Too many authentication attempts. Please wait a minute and try again.');
    }
    current.count++;
  }

  app.setErrorHandler((error, request, reply) => {
    const pgErr = error as Error & { statusCode?: number; code?: string; constraint?: string };
    const pgMapped = mapPostgresError(pgErr);
    const statusCode = error instanceof z.ZodError ? 400 : pgMapped ? pgMapped.status : pgErr.statusCode ?? 500;

    if (statusCode >= 500) {
      request.log.error(error);
    }

    let message: string;
    if (statusCode >= 500) {
      message = 'Internal server error — please try again shortly.';
    } else if (error instanceof z.ZodError) {
      message = formatZodError(error);
    } else if (pgMapped) {
      message = pgMapped.message;
    } else if (pgErr.code === 'FST_ERR_CTP_INVALID_JSON_BODY') {
      message = 'Malformed JSON in request body.';
    } else if (statusCode === 413) {
      message = 'Request payload is too large.';
    } else {
      message = pgErr.message;
    }

    if (statusCode === 429) {
      reply.header('Retry-After', '60');
    }
    reply.code(statusCode).send({
      statusCode,
      error: STATUS_CODES[statusCode] ?? 'Error',
      message,
    });
  });

  app.setNotFoundHandler((_, reply) =>
    reply.code(404).send({
      statusCode: 404,
      error: 'Not Found',
      message: 'Endpoint does not exist',
    }),
  );

  app.addHook('onRequest', async (request, reply) => {
    const incomingOrigin = request.headers.origin;
    if (incomingOrigin && allowedOrigins.includes(incomingOrigin)) {
      reply
        .header('Access-Control-Allow-Origin', incomingOrigin)
        .header('Access-Control-Allow-Credentials', 'true')
        .header('Vary', 'Origin')
        .header('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-CSRF-Token, X-Auth-Mode, X-Auth-Scope, Idempotency-Key')
        .header('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS')
        .header('Access-Control-Expose-Headers', 'Content-Disposition, X-CSRF-Token');
    }
    if (request.method === 'OPTIONS') {
      return reply.code(204).send();
    }
  });

  app.addHook('onSend', async (_, reply) => {
    reply
      .header('X-Content-Type-Options', 'nosniff')
      .header('X-Frame-Options', 'DENY')
      .header('Referrer-Policy', 'no-referrer')
      .header('X-Permitted-Cross-Domain-Policies', 'none')
      .header('Cache-Control', 'no-store');
  });

  app.options('/*', () => null);

  async function requireIdentity(
    request: FastifyRequest,
    reply: FastifyReply,
    adminOnly: boolean,
    mutate: boolean,
  ): Promise<{ user: Identity; token: string; viaCookie: boolean; expiresAt?: number }> {
    const bearer = request.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
    if (bearer) {
      const user = await auth.verify(bearer);
      ensure(
        !adminOnly || user.role === 'admin' || user.role === 'manager',
        403,
        'Manager or admin privileges are required for this action.',
      );
      return { user, token: bearer, viaCookie: false, expiresAt: readJwtExp(bearer) };
    }

    const names = cookieNames(request);
    const cookies = parseCookies(request.headers.cookie);
    const cookieToken = cookies[names.session];
    const refreshToken = cookies[names.refresh];
    ensure(cookieToken || refreshToken, 401, 'Authentication required. Please sign in to continue.');

    if (mutate) {
      verifyCsrf(request);
    }

    if (cookieToken) {
      try {
        const user = await auth.verify(cookieToken);
        ensure(
          !adminOnly || user.role === 'admin' || user.role === 'manager',
          403,
          'Manager or admin privileges are required for this action.',
        );
        return { user, token: cookieToken, viaCookie: true, expiresAt: readJwtExp(cookieToken) };
      } catch (error) {
        if (!(error instanceof Failure && error.statusCode === 401) || !refreshToken) {
          throw error;
        }
      }
    }

    let rotated: Session;
    let user: Identity;
    try {
      rotated = await rotateSession(refreshToken!);
      user = await auth.verify(rotated.accessToken);
    } catch {
      clearAuthCookies(request, reply);
      throw new Failure(401, 'Your session is invalid or has expired. Please sign in again.');
    }

    ensure(
      !adminOnly || user.role === 'admin' || user.role === 'manager',
      403,
      'Manager or admin privileges are required for this action.',
    );
    setAuthCookies(
      request,
      reply,
      rotated.accessToken,
      rotated.expiresAt,
      rotated.refreshToken,
      cookies[names.csrf],
    );
    return { user, token: rotated.accessToken, viaCookie: true, expiresAt: rotated.expiresAt };
  }

  function registerRoute<B, Q, P, R>(
    method: 'GET' | 'POST' | 'PATCH',
    url: string,
    access: 'public' | 'user' | 'admin',
    schemas: {
      body?: z.ZodType<B, z.ZodTypeDef, unknown>;
      query?: z.ZodType<Q, z.ZodTypeDef, unknown>;
      params?: z.ZodType<P, z.ZodTypeDef, unknown>;
    },
    handler: (ctx: {
      body: B;
      query: Q;
      params: P;
      tx: Tx;
      user: Identity;
      at: string;
      ip: string;
      request: FastifyRequest;
      reply: FastifyReply;
      token: string;
      viaCookie: boolean;
      expiresAt?: number;
    }) => Promise<R>,
    csv = false,
    resolveLockKey?: (ctx: { body: B; params: P; user: Identity }) => string | null | undefined,
  ) {
    app.route({
      method,
      url,
      handler: async (request, reply) => {
        const body = (schemas.body ?? emptySchema).parse(request.body ?? {}) as B;
        const query = (schemas.query ?? emptySchema).parse(request.query ?? {}) as Q;
        const params = (schemas.params ?? emptySchema).parse(request.params ?? {}) as P;

        if (access === 'public') {
          return handler({
            body,
            query,
            params,
            at: now(),
            tx: null as unknown as Tx,
            user: null as unknown as Identity,
            ip: request.ip,
            request,
            reply,
            token: '',
            viaCookie: false,
          });
        }

        const mutate = method !== 'GET';
        const { user, token, viaCookie, expiresAt } = await requireIdentity(
          request,
          reply,
          access === 'admin',
          mutate,
        );

        const idemKey = method === 'POST' ? readIdempotencyKey(request) : undefined;
        const cacheKey = idemKey ? `${user.id}:${method}:${request.url}:${idemKey}` : undefined;
        const bodyHash = cacheKey ? hashPayload(body) : undefined;
        if (cacheKey && bodyHash) {
          const nowMs = Date.now();
          const hit = idempotencyCache.get(cacheKey);
          if (hit && hit.expiresAt > nowMs) {
            ensure(hit.bodyHash === bodyHash, 409, 'Idempotency key was already used with a different request payload.');
            return hit.response as R;
          }
        }

        const lockKey = mutate ? (resolveLockKey ? resolveLockKey({ body, params, user }) : user.id) : undefined;
        const result = await db.with(
          user,
          mutate,
          async (tx) => {
            const profile = (await tx.read('profiles', { id: user.id }))[0];
            ensure(profile, 403, 'Account profile is missing — contact support');
            ensure(profile.role === user.role, 403, 'Account role changed — sign in again to refresh permissions');
            return handler({
              body,
              query,
              params,
              tx,
              user,
              at: now(),
              ip: request.ip,
              request,
              reply,
              token,
              viaCookie,
              expiresAt,
            });
          },
          lockKey,
        );

        if (cacheKey && bodyHash) {
          if (idempotencyCache.size >= IDEMPOTENCY_MAX_ENTRIES) {
            const nowMs = Date.now();
            for (const [k, v] of idempotencyCache) {
              if (v.expiresAt <= nowMs) idempotencyCache.delete(k);
            }
            if (idempotencyCache.size >= IDEMPOTENCY_MAX_ENTRIES) {
              const firstKey = idempotencyCache.keys().next().value;
              if (firstKey) idempotencyCache.delete(firstKey);
            }
          }
          idempotencyCache.set(cacheKey, { bodyHash, response: result, expiresAt: Date.now() + IDEMPOTENCY_TTL_MS });
        }

        if (csv) {
          reply.type('text/csv; charset=utf-8');
          if (!reply.hasHeader('Content-Disposition')) {
            reply.header('Content-Disposition', 'attachment; filename="shiftline-report.csv"');
          }
        }
        return result;
      },
    });
  }

  registerRoute(
    'POST',
    '/auth/register',
    'public',
    { body: z.object({ name: requiredTextSchema, email: emailSchema, password: registerPasswordSchema }).strict() },
    async ({ body, ip }) => {
      checkRateLimit('register', ip, 15);
      return auth.register(body.name, body.email, body.password);
    },
  );

  registerRoute(
    'POST',
    '/auth/login',
    'public',
    { body: z.object({ email: emailSchema, password: loginPasswordSchema }).strict() },
    async ({ body, ip, request, reply }) => {
      const failKey = `login:${ip}`;
      const existing = authAttempts.get(failKey);
      if (existing && existing.resetAt > Date.now() && existing.count >= 25) {
        throw new Failure(429, 'Too many failed sign-in attempts. Please wait a minute and try again.');
      }
      try {
        const session = await auth.login(body.email, body.password);
        authAttempts.delete(failKey);
        setAuthCookies(request, reply, session.accessToken, session.expiresAt, session.refreshToken);
        if (request.headers['x-auth-mode'] === 'cookie') {
          return { expiresAt: session.expiresAt, cookieAuth: true };
        }
        return {
          accessToken: session.accessToken,
          refreshToken: session.refreshToken,
          expiresAt: session.expiresAt,
        };
      } catch (error) {
        checkRateLimit('login', ip, 25);
        throw error;
      }
    },
  );

  registerRoute(
    'POST',
    '/auth/refresh',
    'public',
    { body: z.object({ refreshToken: z.string().min(1).max(4096) }).strict() },
    async ({ body, ip }) => {
      checkRateLimit('refresh', ip, 30);
      const rotated = await rotateSession(body.refreshToken);
      return {
        accessToken: rotated.accessToken,
        refreshToken: rotated.refreshToken,
        expiresAt: rotated.expiresAt,
      };
    },
  );

  registerRoute('POST', '/auth/logout', 'public', {}, async ({ request, reply }) => {
    const names = cookieNames(request);
    const cookies = parseCookies(request.headers.cookie);
    const bearer = request.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
    if (cookies[names.session] || cookies[names.refresh]) {
      verifyCsrf(request);
    }
    const tokenToRevoke = bearer ?? cookies[names.session];
    if (tokenToRevoke) {
      await auth.logout(tokenToRevoke).catch(() => undefined);
    }
    clearAuthCookies(request, reply);
    return { loggedOut: true };
  });

  registerRoute(
    'POST',
    '/auth/forgot-password',
    'public',
    { body: z.object({ email: emailSchema }).strict() },
    async ({ body, ip }) => {
      checkRateLimit('forgot', ip, 15);
      await auth.forgot(body.email);
      return { accepted: true };
    },
  );

  registerRoute('GET', '/auth/me', 'user', {}, async ({ tx, user, request, reply, token, viaCookie, expiresAt }) => {
    const profile = (await tx.read('profiles', { id: user.id }))[0];
    const breakRule = (await tx.read('break_rules', { id: 1 }))[0] ?? defaultRule;
    const avatarUrl = profile.avatar_path ? await storage.avatar(profile.avatar_path, user) : null;
    if (viaCookie) {
      const names = cookieNames(request);
      const cookies = parseCookies(request.headers.cookie);
      let csrf = String(reply.getHeader('x-csrf-token') ?? cookies[names.csrf] ?? '');
      if (!csrf) {
        csrf = randomBytes(32).toString('hex');
        if (!reply.getHeader('set-cookie')) {
          reply.header('Set-Cookie', formatCookie(names.csrf, csrf, REFRESH_MAX_AGE, false, isSecureRequest(request)));
        }
        reply.header('X-CSRF-Token', csrf);
      } else {
        reply.header('X-CSRF-Token', csrf);
      }
    }
    return {
      id: profile.id,
      name: profile.name,
      role: profile.role,
      weekly_target_hours: profile.weekly_target_hours,
      avatarUrl,
      breakRule,
      expiresAt,
    };
  });

  // Cookie-authenticated SSE stream replaces exposing the raw JWT as realtimeToken.
  app.get('/events', async (request, reply) => {
    await requireIdentity(request, reply, true, false);
    const incomingOrigin = request.headers.origin;
    if (incomingOrigin && allowedOrigins.includes(incomingOrigin)) {
      reply.raw.setHeader('Access-Control-Allow-Origin', incomingOrigin);
      reply.raw.setHeader('Access-Control-Allow-Credentials', 'true');
      reply.raw.setHeader('Vary', 'Origin');
    }
    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    reply.raw.write(': connected\n\n');
    const send = (frame: string) => {
      try {
        reply.raw.write(frame);
      } catch {
        sseSubscribers.delete(send);
      }
    };
    sseSubscribers.add(send);
    const heartbeat = setInterval(() => send(': ping\n\n'), 25_000);
    heartbeat.unref();
    request.raw.on('close', () => {
      clearInterval(heartbeat);
      sseSubscribers.delete(send);
    });
  });

  app.addHook('onClose', async () => {
    sseSubscribers.clear();
  });

  registerRoute(
    'GET',
    '/shifts/my',
    'user',
    { query: z.object(dateRangeShape).strict() },
    async ({ tx, user, query }) => {
      const all = await tx.read('shifts', { user_id: user.id, cancelled: false });
      const shifts = all
        .filter((shift) => inRange(cairoDay(shift.planned_start), query.from, query.to))
        .sort((left, right) => left.planned_start.localeCompare(right.planned_start));
      return { shifts };
    },
  );

  registerRoute(
    'GET',
    '/shifts',
    'admin',
    { query: z.object({ employeeId: uuidSchema.optional(), week: daySchema.optional() }).strict() },
    async ({ tx, query, at }) => {
      const span = periodBounds(query.week ?? cairoDay(at), 'week');
      const filter = query.employeeId ? { user_id: query.employeeId, cancelled: false } : { cancelled: false };
      const shifts = (await tx.read('shifts', filter)).filter((shift) =>
        inRange(cairoDay(shift.planned_start), span.from, span.to),
      );
      const employees = (await tx.read('profiles', { role: 'employee' })).map(({ id, name }) => ({ id, name }));
      return { shifts, employees, ...span };
    },
  );

  async function saveShift(tx: Tx, shift: Shift) {
    ensure(
      Date.parse(shift.planned_start) < Date.parse(shift.planned_end),
      400,
      'Shift end time must be after start time',
    );
    const matchingEmployees = await tx.read('profiles', { id: shift.user_id, role: 'employee' });
    ensure(matchingEmployees.length, 404, 'Selected employee was not found');

    if (!shift.cancelled) {
      const activeShifts = await tx.read('shifts', { user_id: shift.user_id, cancelled: false });
      const overlaps = activeShifts.some(
        (other) =>
          other.id !== shift.id &&
          conflict(shift.planned_start, shift.planned_end, other.planned_start, other.planned_end),
      );
      ensure(!overlaps, 409, 'Shift overlaps another shift');
    }

    await tx.write('shifts', shift);
    return shift;
  }

  registerRoute(
    'POST',
    '/shifts',
    'admin',
    { body: shiftFieldsSchema },
    async ({ tx, body }) => saveShift(tx, { ...body, id: randomUUID(), cancelled: false }),
    false,
    ({ body }) => body.user_id,
  );

  registerRoute(
    'PATCH',
    '/shifts/:id',
    'admin',
    {
      params: idParamsSchema,
      body: shiftFieldsSchema
        .omit({ user_id: true })
        .partial()
        .extend({ cancelled: z.literal(true).optional() })
        .refine((patch) => Object.keys(patch).length > 0, 'Provide at least one shift field to update.'),
    },
    async ({ tx, params, body }) => {
      const [initial] = await tx.read('shifts', { id: params.id });
      ensure(initial, 404, 'Scheduled shift was not found.');
      await tx.lock(initial.user_id);
      const [shift] = await tx.read('shifts', { id: params.id });
      ensure(shift, 404, 'Scheduled shift was not found.');

      const linkedEntries = await tx.read('time_entries', { shift_id: shift.id });
      ensure(!linkedEntries.length, 409, 'Cannot edit or cancel a shift that already has a recorded time entry.');

      return saveShift(tx, { ...shift, ...body });
    },
    false,
    () => null,
  );

  registerRoute('POST', '/time-entries/clock-in', 'user', {}, async ({ tx, user, at }) => {
    const entry = await clockIn(tx, user, at);
    emitLiveEvent({ table: 'time_entries', eventType: 'INSERT', userId: user.id, entryId: entry.id });
    return entry;
  });
  registerRoute('POST', '/time-entries/clock-out', 'user', {}, async ({ tx, user, at }) => {
    const entry = await clockOut(tx, user, at);
    emitLiveEvent({ table: 'time_entries', eventType: 'UPDATE', userId: user.id, entryId: entry.id });
    return entry;
  });
  registerRoute(
    'POST',
    '/time-entries/:id/breaks',
    'user',
    { params: idParamsSchema },
    async ({ tx, user, params, at }) => {
      const entry = await startBreak(tx, user, params.id, at);
      emitLiveEvent({ table: 'breaks', eventType: 'INSERT', userId: user.id, entryId: entry.id });
      return entry;
    },
  );
  registerRoute(
    'PATCH',
    '/breaks/:id/end',
    'user',
    { params: idParamsSchema },
    async ({ tx, user, params, at }) => {
      const entry = await endBreak(tx, user, params.id, at);
      emitLiveEvent({ table: 'breaks', eventType: 'UPDATE', userId: user.id, entryId: entry.id });
      return entry;
    },
  );

  async function listEntries(tx: Tx, query: ListQuery, at: string, includeActive = false) {
    ensure(!query.from || !query.to || query.from <= query.to, 400, 'Start date cannot be after end date.');

    const allEntries = (await tx.read('time_entries', query.employeeId ? { user_id: query.employeeId } : {})).sort(
      (left, right) => right.clock_in.localeCompare(left.clock_in),
    );
    const filtered = allEntries.filter((entry) => {
      const dayMatch = inRange(cairoDay(entry.clock_in), query.date ?? query.from, query.date ?? query.to);
      if (!dayMatch) {
        return false;
      }
      if (!query.status) {
        return true;
      }
      return query.status === 'open' ? !entry.clock_out : entry.status === query.status && Boolean(entry.clock_out);
    });

    const pageEntries = filtered.slice((query.page - 1) * query.limit, query.page * query.limit);
    const active = includeActive ? allEntries.find((entry) => !entry.clock_out) : undefined;
    const combined =
      active && !pageEntries.some((entry) => entry.id === active.id) ? [...pageEntries, active] : pageEntries;
    const decoratedById = new Map((await viewEntries(tx, combined, at)).map((entry) => [entry.id, entry]));

    return {
      items: pageEntries.map((entry) => decoratedById.get(entry.id)!),
      total: filtered.length,
      active: active ? decoratedById.get(active.id)! : null,
      serverTime: at,
    };
  }

  registerRoute(
    'GET',
    '/time-entries/my',
    'user',
    { query: z.object({ ...dateRangeShape, ...pagingShape }).strict() },
    ({ tx, query, user, at }) => listEntries(tx, { ...query, employeeId: user.id }, at, true),
  );

  registerRoute(
    'GET',
    '/time-entries',
    'admin',
    {
      query: z
        .object({
          ...dateRangeShape,
          ...pagingShape,
          date: daySchema.optional(),
          employeeId: uuidSchema.optional(),
          status: z.enum(['open', 'pending', 'corrected', 'approved']).optional(),
        })
        .strict(),
    },
    ({ tx, query, at }) => listEntries(tx, query, at),
  );

  registerRoute(
    'PATCH',
    '/time-entries/:id',
    'admin',
    {
      params: idParamsSchema,
      body: z
        .object({
          clock_in: instantSchema,
          clock_out: instantSchema,
          correction_note: z.string().trim().min(1).max(500),
        })
        .strict(),
    },
    async ({ tx, user, params, body, at }) => {
      const entry = await review(tx, user, params.id, at, body);
      emitLiveEvent({ table: 'time_entries', eventType: 'UPDATE', userId: entry.user_id, entryId: entry.id });
      return entry;
    },
    false,
    () => null,
  );

  registerRoute(
    'PATCH',
    '/time-entries/:id/approve',
    'admin',
    { params: idParamsSchema },
    async ({ tx, user, params, at }) => {
      const entry = await review(tx, user, params.id, at);
      emitLiveEvent({ table: 'time_entries', eventType: 'UPDATE', userId: entry.user_id, entryId: entry.id });
      return entry;
    },
    false,
    () => null,
  );

  registerRoute(
    'POST',
    '/time-entries/:id/force-close',
    'admin',
    {
      params: idParamsSchema,
      body: z
        .object({
          clock_out: instantSchema,
          correction_note: z.string().trim().min(1).max(500),
        })
        .strict(),
    },
    async ({ tx, user, params, body, at }) => {
      const entry = await forceClose(tx, user, params.id, at, body);
      emitLiveEvent({ table: 'time_entries', eventType: 'UPDATE', userId: entry.user_id, entryId: entry.id });
      return entry;
    },
    false,
    () => null,
  );

  registerRoute(
    'GET',
    '/time-entries/:id/audit',
    'admin',
    { params: idParamsSchema },
    async ({ tx, params }) => {
      const [entry] = await tx.read('time_entries', { id: params.id });
      ensure(entry, 404, 'Attendance record was not found.');
      const audits = (await tx.read('time_entry_audits', { time_entry_id: params.id })).sort((a, b) =>
        a.created_at.localeCompare(b.created_at),
      );
      return { audits };
    },
  );

  registerRoute('GET', '/reports/summary', 'admin', { query: reportQuerySchema }, ({ tx, query, at }) =>
    summary(tx, { ...query, date: query.date ?? cairoDay(at) }, at),
  );

  registerRoute(
    'GET',
    '/reports/export',
    'admin',
    { query: reportQuerySchema },
    async ({ tx, query, user, at, reply }) => {
      const report = await summary(tx, { ...query, date: query.date ?? cairoDay(at) }, at);
      const [manager, employee] = await Promise.all([
        tx.read('profiles', { id: user.id }),
        query.employeeId ? tx.read('profiles', { id: query.employeeId }) : Promise.resolve([]),
      ]);
      const csv = toCsv(report, {
        period: query.period,
        employeeName: query.employeeId ? (employee[0]?.name ?? query.employeeId) : undefined,
        generatedAt: at,
        generatedBy: manager[0]?.name,
      });
      reply.header(
        'Content-Disposition',
        `attachment; filename="${reportFilename(query.period, report.from, report.to)}"`,
      );
      await storage.export(csv, user);
      return csv;
    },
    true,
  );

  return app;
}
