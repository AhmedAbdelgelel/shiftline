import { randomUUID } from 'node:crypto';
import { Pool, type QueryResultRow } from 'pg';
import {
  ensure,
  Failure,
  type Auth,
  type Database,
  type FilterOf,
  type Identity,
  type Storage,
  type Table,
  type Tables,
  type Tx,
} from './model';

export type SupabaseConfig = {
  url: string;
  key: string;
  resetRedirect: string;
};

function mapSupabaseError(
  path: string,
  status: number,
  payload: Record<string, unknown> | null,
): { code: number; message: string } {
  const errCode = String(payload?.error_code ?? payload?.code ?? '').toLowerCase();
  const rawMsg = String(payload?.msg ?? payload?.error_description ?? payload?.message ?? payload?.error ?? '').trim();
  const lower = rawMsg.toLowerCase();

  if (status === 429 || errCode.includes('rate_limit') || lower.includes('rate limit')) {
    return { code: 429, message: 'Too many requests right now. Please wait a minute and try again.' };
  }
  if (errCode === 'invalid_credentials' || lower.includes('invalid login credentials')) {
    return { code: 401, message: 'Incorrect email or password.' };
  }
  if (errCode === 'email_not_confirmed' || lower.includes('email not confirmed')) {
    return { code: 403, message: 'Please verify your email address before signing in.' };
  }
  if (
    errCode === 'user_already_exists' ||
    errCode === 'email_exists' ||
    lower.includes('already registered') ||
    lower.includes('already exists')
  ) {
    return { code: 409, message: 'An account with this email already exists.' };
  }
  if (errCode === 'weak_password' || lower.includes('password should be at least')) {
    return { code: 400, message: 'Password is too weak. Use at least 8 characters.' };
  }
  if (errCode === 'same_password' || lower.includes('different from the old password')) {
    return { code: 400, message: 'New password must be different from your current password.' };
  }
  if (errCode === 'otp_expired' || errCode === 'flow_state_expired' || lower.includes('expired')) {
    return { code: 401, message: 'This verification link or code has expired. Please request a new one.' };
  }
  if (errCode === 'signup_disabled' || errCode === 'email_provider_disabled') {
    return { code: 403, message: 'Email sign-up is currently disabled. Contact your administrator.' };
  }
  if (errCode === 'bad_jwt' || errCode === 'session_not_found') {
    return { code: 401, message: 'Your session is invalid or has expired. Please sign in again.' };
  }
  if (
    errCode === 'email_address_invalid' ||
    errCode === 'validation_failed' ||
    lower.includes('unable to validate email') ||
    lower.includes('invalid format')
  ) {
    return { code: 400, message: 'Please enter a valid email address.' };
  }
  if (errCode === 'user_banned') {
    return { code: 403, message: 'This account is currently disabled. Contact your administrator.' };
  }
  if (path.startsWith('/storage/v1/object/sign/avatars')) {
    return { code: status >= 500 ? 502 : status, message: 'Unable to load profile image right now.' };
  }
  if (path.startsWith('/storage/v1/object/reports')) {
    return { code: status >= 500 ? 502 : status, message: 'Unable to archive CSV report to storage.' };
  }
  if (path === '/auth/v1/user' && (status === 401 || status === 403)) {
    return { code: 401, message: 'Your session is invalid or has expired. Please sign in again.' };
  }

  const code = status >= 500 ? 502 : status;
  if (rawMsg && status < 500 && !/jwt|secret|postgres|sql|schema|internal/i.test(rawMsg)) {
    return { code, message: rawMsg };
  }
  return {
    code,
    message: status >= 500 ? 'Authentication service is temporarily unavailable.' : 'Request could not be completed.',
  };
}

export function supabase(config: SupabaseConfig) {
  const base = config.url.replace(/\/$/, '');

  async function request<T>(
    path: string,
    opts: { method?: string; token?: string; body?: unknown; csv?: string; key?: string } = {},
  ): Promise<T> {
    const key = opts.key ?? config.key;
    const headers: Record<string, string> = {
      apikey: key,
      Authorization: `Bearer ${opts.token ?? key}`,
    };
    if (opts.csv) {
      headers['Content-Type'] = 'text/csv; charset=utf-8';
    } else if (opts.body) {
      headers['Content-Type'] = 'application/json';
    }

    let response: Response;
    try {
      response = await fetch(`${base}${path}`, {
        method: opts.method ?? 'GET',
        headers,
        body: opts.csv ?? (opts.body ? JSON.stringify(opts.body) : undefined),
        signal: AbortSignal.timeout(12000),
      });
    } catch (error) {
      const timedOut = error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError');
      throw new Failure(
        timedOut ? 504 : 502,
        timedOut
          ? 'Authentication service timed out. Please try again.'
          : 'Unable to connect to authentication service.',
      );
    }

    const raw = await response.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      const mapped = mapSupabaseError(path, response.status, parsed);
      throw new Failure(mapped.code, mapped.message);
    }

    return parsed as T;
  }

  const auth: Auth = {
    async register(name, email, password) {
      const res = await request<{ access_token?: string | null }>('/auth/v1/signup', {
        method: 'POST',
        body: { email, password, data: { name } },
      });
      return { requiresConfirmation: !res?.access_token };
    },

    async login(email, password) {
      const data = await request<{
        access_token: string;
        refresh_token?: string;
        expires_at?: number;
        expires_in: number;
      }>('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
      return {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAt: data.expires_at ?? Math.floor(Date.now() / 1000) + data.expires_in,
      };
    },

    async refresh(refreshToken) {
      try {
        const data = await request<{
          access_token: string;
          refresh_token?: string;
          expires_at?: number;
          expires_in: number;
        }>('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
          body: { refresh_token: refreshToken },
        });
        return {
          accessToken: data.access_token,
          refreshToken: data.refresh_token ?? refreshToken,
          expiresAt: data.expires_at ?? Math.floor(Date.now() / 1000) + data.expires_in,
        };
      } catch (error) {
        if (error instanceof Failure && [400, 401, 403].includes(error.statusCode)) {
          throw new Failure(401, 'Your session is invalid or has expired. Please sign in again.');
        }
        throw error;
      }
    },

    async logout(accessToken) {
      try {
        await request('/auth/v1/logout', { method: 'POST', token: accessToken });
      } catch (error) {
        if (error instanceof Failure && [400, 401, 403, 404].includes(error.statusCode)) {
          return;
        }
        throw error;
      }
    },

    async forgot(email) {
      await request(`/auth/v1/recover?redirect_to=${encodeURIComponent(config.resetRedirect)}`, {
        method: 'POST',
        body: { email },
      });
    },

    async verify(token) {
      try {
        const data = await request<{ id: string; app_metadata?: { role?: string } }>('/auth/v1/user', { token });
        const role = data.app_metadata?.role ?? 'employee';
        ensure(role === 'employee' || role === 'manager' || role === 'admin', 403, 'Account role is invalid');
        return { id: data.id, role, token };
      } catch (error) {
        if (error instanceof Failure && [400, 401, 403].includes(error.statusCode)) {
          throw new Failure(401, 'Invalid session');
        }
        throw error;
      }
    },
  };

  const encodeObjectPath = (path: string) => path.split('/').map(encodeURIComponent).join('/');

  const storage: Storage = {
    async avatar(path, user) {
      const result = await request<{ signedURL: string }>(
        `/storage/v1/object/sign/avatars/${encodeObjectPath(path)}`,
        { method: 'POST', body: { expiresIn: 300 }, token: user.token },
      );
      return `${base}/storage/v1${result.signedURL}`;
    },

    async export(csv, user) {
      await request(`/storage/v1/object/reports/${user.id}/${randomUUID()}.csv`, {
        method: 'POST',
        token: user.token,
        csv,
      });
    },
  };

  return { auth, storage, request };
}

const columns: Record<Table, string[]> = {
  profiles: ['id', 'name', 'role', 'weekly_target_hours', 'avatar_path'],
  shifts: ['id', 'user_id', 'planned_start', 'planned_end', 'location', 'cancelled'],
  time_entries: ['id', 'user_id', 'shift_id', 'clock_in', 'clock_out', 'status', 'corrected_by', 'correction_note'],
  time_entry_audits: [
    'id',
    'time_entry_id',
    'actor_id',
    'action',
    'old_clock_in',
    'old_clock_out',
    'new_clock_in',
    'new_clock_out',
    'note',
    'created_at',
  ],
  breaks: ['id', 'time_entry_id', 'start_at', 'end_at'],
  break_rules: ['id', 'min_work_minutes', 'required_break_minutes'],
};

export function postgres(pool: Pool): Database {
  return {
    async with<T>(user: Identity, mutate: boolean, work: (tx: Tx) => Promise<T>, lockKey?: string | null): Promise<T> {
      const conn = await pool.connect();
      let chain: Promise<unknown> = Promise.resolve();

      const query = <R extends QueryResultRow = QueryResultRow>(sql: string, params?: unknown[]) => {
        const next = chain.then(() => conn.query<R>(sql, params));
        chain = next.catch(() => {});
        return next;
      };

      try {
        await query(mutate ? 'BEGIN' : 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const claims = JSON.stringify({ sub: user.id, app_metadata: { role: user.role } });
        if (mutate && lockKey !== null) {
          // Per-user/per-target advisory lock avoids serializing unrelated users' writes.
          await query(
            "SELECT set_config('role','waqt_api',true), set_config('request.jwt.claims',$1,true), pg_advisory_xact_lock(hashtextextended($2, 0))",
            [claims, lockKey ?? user.id],
          );
        } else {
          await query(
            "SELECT set_config('role','waqt_api',true), set_config('request.jwt.claims',$1,true)",
            [claims],
          );
        }

        const tx: Tx = {
          async read<K extends Table>(table: K, by: FilterOf<Tables[K]> = {}): Promise<Tables[K][]> {
            const filters = Object.entries(by);
            const params: unknown[] = [];
            const clauses: string[] = [];
            for (const [column, value] of filters) {
              if (!columns[table].includes(column)) {
                throw new Error('Invalid column');
              }
              if (Array.isArray(value)) {
                if (value.length === 0) return [];
                params.push(value);
                clauses.push(`${column} = ANY($${params.length})`);
              } else {
                params.push(value);
                clauses.push(`${column} IS NOT DISTINCT FROM $${params.length}`);
              }
            }
            const whereClause = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';
            const data = await query(`SELECT ${columns[table].join(',')} FROM public.${table}${whereClause}`, params);
            return data.rows.map((row) => {
              const formatted = Object.entries(row).map(([key, value]) => [
                key,
                value instanceof Date ? value.toISOString() : value,
              ]);
              return Object.fromEntries(formatted) as Tables[K];
            });
          },

          async write<K extends Table>(table: K, row: Tables[K]) {
            const cols = columns[table];
            const values = row as Record<string, unknown>;
            const placeholders = cols.map((_, index) => `$${index + 1}`).join(',');
            const updates = cols
              .slice(1)
              .map((col) => `${col}=excluded.${col}`)
              .join(',');
            await query(
              `INSERT INTO public.${table} (${cols.join(',')}) VALUES (${placeholders}) ON CONFLICT (id) DO UPDATE SET ${updates}`,
              cols.map((col) => values[col]),
            );
          },
          async lock(key: string) {
            if (!mutate) return;
            await query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [key]);
          },
        };

        const result = await work(tx);
        await query('COMMIT');
        return result;
      } catch (error) {
        await query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        conn.release();
      }
    },
  };
}
