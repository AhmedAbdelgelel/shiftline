export type Lang = 'en' | 'ar';
export type CookieScope = 'user' | 'admin';
export type Session = { accessToken?: string; refreshToken?: string; expiresAt: number; cookieAuth?: boolean };
export type Profile = {
  id: string;
  name: string;
  role: 'employee' | 'admin' | 'manager';
  weekly_target_hours: number;
  avatarUrl: string | null;
  breakRule: { min_work_minutes: number; required_break_minutes: number };
  expiresAt?: number;
};
export type Shift = {
  id: string;
  user_id: string;
  planned_start: string;
  planned_end: string;
  location: string;
  cancelled: boolean;
};
export type Break = { id: string; start_at: string; end_at: string | null };
export type Entry = {
  id: string;
  user_id: string;
  shift_id: string | null;
  clock_in: string;
  clock_out: string | null;
  status: 'pending' | 'corrected' | 'approved';
  correction_note: string | null;
  breaks: Break[];
  netSeconds: number;
  overtimeSeconds: number;
  breakSeconds: number;
  breakWarning: boolean;
  late: boolean;
};
export type Items = { items: Entry[]; total: number; active: Entry | null; serverTime: string };
export type Member = { id: string; name: string };
export type Plan = { shifts: Shift[]; employees: Member[]; from: string; to: string };
export type Report = {
  from: string;
  to: string;
  totals: { netSeconds: number; overtimeSeconds: number; late: number };
  lateToday: number;
  live: { id: string; name: string; clock_in: string; onBreak: boolean }[];
  rows: {
    date: string;
    user_id: string;
    name: string;
    netSeconds: number;
    overtimeSeconds: number;
    late: number;
  }[];
};

export const timezone = 'Africa/Cairo';

export function shortTime(value: string | null): string {
  if (!value) {
    return '—';
  }
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value));
}

export function humanDay(value: string, lang: Lang = 'en'): string {
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
    timeZone: timezone,
    day: 'numeric',
    month: 'short',
    weekday: 'short',
  }).format(new Date(value));
}

export function cairoDate(value = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  return ['year', 'month', 'day'].map((key) => parts.find((part) => part.type === key)?.value).join('-');
}

export function move(dateText: string, days: number): string {
  return new Date(Date.parse(dateText) + days * 86400000).toISOString().slice(0, 10);
}

export function cairoInstant(date: string, time: string, lang: Lang = 'en'): string {
  const local = time.length === 5 ? `${time}:00` : time;
  const desired = Date.parse(`${date}T${local}Z`);
  const invalidTime = () =>
    new Error(
      lang === 'ar'
        ? 'أدخل تاريخًا ووقتًا صالحين بتوقيت القاهرة.'
        : 'Enter a valid date and time in the Cairo timezone.',
    );
  if (!Number.isFinite(desired)) {
    throw invalidTime();
  }
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    timeZoneName: 'longOffset',
  });
  const offsetFor = (timestamp: number) => {
    const part = formatter.formatToParts(new Date(timestamp)).find((item) => item.type === 'timeZoneName')!;
    return part.value.replace('GMT', '') || '+00:00';
  };
  const first = Date.parse(`${date}T${local}${offsetFor(desired)}`);
  const result = new Date(`${date}T${local}${offsetFor(first)}`);
  if (shortTime(result.toISOString()) !== time.slice(0, 5) || cairoDate(result) !== date) {
    throw invalidTime();
  }
  return result.toISOString();
}

export function cairoInputValue(instant: string): string {
  const date = new Date(instant);
  const seconds = String(date.getUTCSeconds()).padStart(2, '0');
  return `${cairoDate(date)}T${shortTime(instant)}:${seconds}`;
}

export function secondsBetween(startIso: string, endMs: number): number {
  return Math.max(0, Math.floor((endMs - Date.parse(startIso)) / 1000));
}

export function elapsed(entry: Entry, nowMs: number): number {
  const breakSeconds = entry.breaks.reduce((total, item) => {
    const breakEnd = item.end_at ? Date.parse(item.end_at) : nowMs;
    return total + secondsBetween(item.start_at, breakEnd);
  }, 0);
  const entryEnd = entry.clock_out ? Date.parse(entry.clock_out) : nowMs;
  return Math.max(0, secondsBetween(entry.clock_in, entryEnd) - breakSeconds);
}

export function duration(value: number, full = false): string {
  const total = Math.max(0, Math.floor(value));
  const pad = (part: number) => String(part).padStart(2, '0');
  const hours = pad(Math.floor(total / 3600));
  const minutes = pad(Math.floor(total / 60) % 60);
  const seconds = pad(total % 60);
  return full ? `${hours}:${minutes}:${seconds}` : `${hours}:${minutes}`;
}

export function expired(session: Session, now = Date.now()): boolean {
  return session.expiresAt * 1000 <= now;
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

export function validateStrongPassword(password: string, lang: Lang = 'en'): string {
  if (!password) {
    return lang === 'ar' ? 'يرجى إدخال كلمة المرور.' : 'Please enter your password.';
  }
  if (password.length < 8 || password.length > 64) {
    return lang === 'ar'
      ? 'يجب أن تكون كلمة المرور بين 8 و64 حرفًا.'
      : 'Password must be between 8 and 64 characters.';
  }
  const missing: string[] = [];
  if (!/[A-Z]/.test(password)) {
    missing.push(lang === 'ar' ? 'حرف كبير (A-Z)' : 'an uppercase letter');
  }
  if (!/[a-z]/.test(password)) {
    missing.push(lang === 'ar' ? 'حرف صغير (a-z)' : 'a lowercase letter');
  }
  if (!/\d/.test(password)) {
    missing.push(lang === 'ar' ? 'رقم (0-9)' : 'a number');
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    missing.push(lang === 'ar' ? 'رمز خاص (مثل !@#$)' : 'a special character (e.g. !@#$)');
  }
  if (missing.length > 0) {
    return lang === 'ar'
      ? `يجب أن تحتوي كلمة المرور على ${missing.join(' و ')}.`
      : `Password must include ${missing.join(', ')}.`;
  }
  return '';
}

export function query(values: Record<string, string | number | undefined>): string {
  const pairs = Object.entries(values)
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([key, value]) => [key, String(value)]);
  return new URLSearchParams(pairs).toString();
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export type RequestOptions = { method?: 'POST' | 'PATCH'; body?: unknown; csv?: boolean; onResponse?: (response: Response) => void };
export type Api = <T>(url: string, options?: RequestOptions) => Promise<T>;

const arabicErrors: Record<string, string> = {
  'Invalid credentials': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  'Incorrect email or password.': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  'Invalid email or password.': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  'Authentication required. Please sign in to continue.': 'يرجى تسجيل الدخول للمتابعة.',
  'Manager or admin privileges are required for this action.': 'هذا الإجراء متاح لحسابات الإدارة فقط.',
  'Account profile is missing — contact support': 'ملف الحساب غير مكتمل — تواصل مع الدعم الفني.',
  'Account role changed — sign in again to refresh permissions': 'تغيّرت صلاحيات الحساب — سجّل الدخول من جديد.',
  'Please verify your email address before signing in.': 'يرجى تأكيد بريدك الإلكتروني قبل تسجيل الدخول.',
  'An account with this email already exists.': 'يوجد حساب مسجّل بهذا البريد الإلكتروني بالفعل.',
  'Password is too weak. Use at least 8 characters.': 'كلمة المرور ضعيفة جدًا. استخدم 8 أحرف على الأقل.',
  'Password must be between 8 and 64 characters.': 'يجب أن تكون كلمة المرور بين 8 و64 حرفًا.',
  'Password must be 64 characters or fewer': 'كلمة المرور يجب ألا تتجاوز 64 حرفًا.',
  'Password must include an uppercase letter': 'يجب أن تحتوي كلمة المرور على حرف كبير (A-Z).',
  'Password must include a lowercase letter': 'يجب أن تحتوي كلمة المرور على حرف صغير (a-z).',
  'Password must include a number': 'يجب أن تحتوي كلمة المرور على رقم (0-9).',
  'Password must include a special character (e.g. !@#$)': 'يجب أن تحتوي كلمة المرور على رمز خاص (مثل !@#$).',
  'New password must be different from your current password.': 'كلمة المرور الجديدة يجب أن تختلف عن الحالية.',
  'This verification link or code has expired. Please request a new one.':
    'انتهت صلاحية رابط أو رمز التحقق. اطلب رابطًا جديدًا.',
  'Your session is invalid or has expired. Please sign in again.': 'انتهت صلاحية الجلسة. سجّل الدخول مرة أخرى.',
  'Please enter a valid email address.': 'أدخل بريدًا إلكترونيًا صحيحًا.',
  'This account is currently disabled. Contact your administrator.': 'الحساب معطّل حاليًا. تواصل مع المسؤول.',
  'Too many requests right now. Please wait a minute and try again.':
    'تم إرسال طلبات كثيرة. انتظر دقيقة وحاول مجددًا.',
  'Too many failed sign-in attempts. Please wait a minute and try again.':
    'محاولات دخول كثيرة خاطئة. انتظر دقيقة وحاول مجددًا.',
  'Too many authentication attempts. Please wait a minute and try again.':
    'محاولات كثيرة متتالية. انتظر دقيقة وحاول مجددًا.',
  'You are already clocked in. Clock out before starting a new shift.':
    'أنت مسجّل حضور بالفعل. سجّل الانصراف أولًا قبل بدء دوام جديد.',
  'Attendance record was not found.': 'سجل الحضور غير موجود.',
  'This attendance record is already closed.': 'سجل الحضور مغلق بالفعل.',
  'A break is already running. End your current break first.':
    'توجد استراحة جارية بالفعل. أنهِ الاستراحة الحالية أولًا.',
  'Break record was not found.': 'سجل الاستراحة غير موجود.',
  'This break has already been ended.': 'تم إنهاء هذه الاستراحة بالفعل.',
  'You are not currently clocked in.': 'لم تسجّل حضورًا حاليًا.',
  'End the running break first': 'أنهِي الاستراحة الجارية قبل تسجيل الانصراف.',
  'End your running break before clocking out.': 'أنهِ الاستراحة الجارية قبل تسجيل الانصراف.',
  'Clock-out time must be after clock-in time.': 'وقت الانصراف يجب أن يكون بعد وقت الحضور.',
  'Cannot review an active shift until the employee clocks out.':
    'لا يمكن مراجعة السجل قبل تسجيل انصراف الموظف.',
  'This attendance entry is already approved and locked.': 'تم اعتماد هذا السجل مسبقًا ولا يمكن تعديله.',
  'Clock-out time cannot be in the future.': 'وقت الانصراف لا يمكن أن يكون في المستقبل.',
  'Corrected shift window must contain all recorded breaks.':
    'يجب أن يشمل وقت الحضور والانصراف المعدّل جميع فترات الاستراحة.',
  'Time entry overlaps another recorded entry for this employee.':
    'التعديل يتداخل مع سجل حضور آخر لنفس الموظف.',
  'Shift overlaps another shift': 'الوردية تتداخل مع وردية أخرى لنفس الموظف.',
  'Shift overlaps another scheduled shift': 'الوردية تتداخل مع وردية مجدولة أخرى.',
  'Shift end time must be after start time': 'وقت نهاية الوردية يجب أن يكون بعد وقت البداية.',
  'Selected employee was not found': 'الموظف المحدد غير موجود.',
  'Scheduled shift was not found.': 'الوردية المحددة غير موجودة.',
  'Cannot edit or cancel a shift that already has a recorded time entry.':
    'لا يمكن تعديل أو إلغاء وردية مرتبطة بسجل حضور.',
  'Start date cannot be after end date.': 'تاريخ البداية لا يمكن أن يكون بعد تاريخ النهاية.',
  'A time entry is already open': 'يوجد دوام مفتوح بالفعل.',
  'A break is already open': 'توجد استراحة مفتوحة بالفعل.',
  'Unable to load profile image right now.': 'تعذّر تحميل صورة الحساب حاليًا.',
  'Unable to archive CSV report to storage.': 'تعذّر حفظ ملف التقرير في التخزين السحابي.',
  'Authentication service timed out. Please try again.': 'انتهت مهلة الاتصال بخدمة المصادقة. حاول مجددًا.',
  'Unable to connect to authentication service.': 'تعذّر الاتصال بخدمة المصادقة.',
  'Cross-site request blocked.': 'تم حظر الطلب لأسباب أمنية.',
  'Invalid or missing CSRF token. Refresh the page and try again.':
    'انتهت صلاحية رمز الحماية. حدّث الصفحة وحاول مجددًا.',
  'You cannot review, correct, or approve your own attendance entry.':
    'لا يمكنك مراجعة أو تعديل أو اعتماد سجل الحضور الخاص بك.',
  'Admin privileges are required to review a manager or admin entry.':
    'تحتاج إلى صلاحية مدير نظام لمراجعة سجل مدير أو مشرف.',
  'Idempotency key was already used with a different request payload.':
    'تم استخدام مفتاح عدم التكرار مسبقًا مع بيانات طلب مختلفة.',
  'Clock-out time must be at or after the open break start.':
    'وقت الانصراف يجب أن يكون عند أو بعد وقت بدء الاستراحة المفتوحة.',
};

function localizeApiMessage(message: string, lang: Lang): string {
  if (!message) {
    return '';
  }
  if (lang !== 'ar') {
    return message;
  }
  return arabicErrors[message] ?? message;
}

function statusFallback(status: number, lang: Lang): string {
  if (status === 401) {
    return lang === 'ar'
      ? 'انتهت صلاحية الجلسة أو بيانات الدخول غير صحيحة.'
      : 'Session expired or credentials are invalid.';
  }
  if (status === 403) {
    return lang === 'ar'
      ? 'ليس لديك صلاحية لتنفيذ هذا الإجراء.'
      : 'You do not have permission to perform this action.';
  }
  if (status === 404) {
    return lang === 'ar' ? 'العنصر المطلوب غير موجود.' : 'The requested record was not found.';
  }
  if (status === 409) {
    return lang === 'ar'
      ? 'يوجد تعارض مع حالة السجل الحالية.'
      : 'This action conflicts with the current record state.';
  }
  if (status === 429) {
    return lang === 'ar'
      ? 'تم إرسال طلبات كثيرة. انتظر دقيقة وحاول مجددًا.'
      : 'Too many requests. Please wait a minute and try again.';
  }
  if (status >= 500) {
    return lang === 'ar'
      ? 'حدث عطل مؤقت في الخادم. حاول مرة أخرى بعد قليل.'
      : 'Server error. Please try again in a moment.';
  }
  return lang === 'ar'
    ? 'تعذّر إتمام الطلب. تحقق من البيانات وحاول مرة أخرى.'
    : 'Request could not be completed. Please check your input.';
}

const csrfMemory: Record<CookieScope, string> = { user: '', admin: '' };

function csrfCookieName(scope: CookieScope): string {
  return scope === 'admin' ? 'shiftline_admin_csrf' : 'shiftline_csrf';
}

function readCsrfToken(scope: CookieScope): string {
  if (typeof document !== 'undefined' && typeof document.cookie === 'string') {
    const target = csrfCookieName(scope);
    for (const part of document.cookie.split(';')) {
      const idx = part.indexOf('=');
      if (idx <= 0) {
        continue;
      }
      if (part.slice(0, idx).trim() === target) {
        const raw = part.slice(idx + 1).trim();
        try {
          const decoded = decodeURIComponent(raw);
          if (decoded) {
            return decoded;
          }
        } catch {
          if (raw) {
            return raw;
          }
        }
      }
    }
  }
  return csrfMemory[scope];
}

function saveCsrfToken(scope: CookieScope, value: string): void {
  if (value) {
    csrfMemory[scope] = value;
  }
}

function clearCsrfToken(scope: CookieScope): void {
  csrfMemory[scope] = '';
}

export function client(
  base: string,
  session: Session | null,
  onExpiry: () => void,
  transport: typeof fetch = fetch,
  lang: Lang = 'en',
  cookieScope?: CookieScope,
): Api {
  return async <T>(path: string, options: RequestOptions = {}) => {
    if (!base) {
      throw new Error(
        lang === 'ar' ? 'عنوان الخادم (API URL) غير مضبوط في الإعدادات.' : 'API URL is missing in configuration.',
      );
    }
    if (!cookieScope && session && expired(session)) {
      onExpiry();
      throw new ApiError(
        401,
        lang === 'ar' ? 'انتهت الجلسة. سجّل الدخول مرة أخرى.' : 'Session expired. Please sign in again.',
      );
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const method = options.method ?? 'GET';
      const url = `${base.replace(/\/$/, '')}${path}`;
      const headers: Record<string, string> = {};
      if (cookieScope) {
        headers['X-Auth-Scope'] = cookieScope;
        if (path === '/auth/login') {
          headers['X-Auth-Mode'] = 'cookie';
        }
        if (method === 'POST' || method === 'PATCH') {
          const csrf = readCsrfToken(cookieScope);
          if (csrf) {
            headers['X-CSRF-Token'] = csrf;
          }
        }
      } else if (session?.accessToken) {
        headers.Authorization = `Bearer ${session.accessToken}`;
      }
      if (options.body !== undefined) {
        headers['Content-Type'] = 'application/json';
      }
      const response = await transport(url, {
        method,
        signal: controller.signal,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        ...(cookieScope ? { credentials: 'include' as const } : {}),
      });
      if (cookieScope) {
        const nextCsrf = response.headers?.get?.('x-csrf-token') ?? '';
        if (nextCsrf) {
          saveCsrfToken(cookieScope, nextCsrf);
        }
        if (path === '/auth/logout') {
          clearCsrfToken(cookieScope);
        }
      }
      if (!response.ok) {
        if (response.status === 401 && session) {
          if (cookieScope) {
            clearCsrfToken(cookieScope);
          }
          onExpiry();
        }
        const payload = await response.json().catch(() => null);
        const serverMessage = typeof payload?.message === 'string' ? payload.message.trim() : '';
        throw new ApiError(
          response.status,
          localizeApiMessage(serverMessage, lang) || statusFallback(response.status, lang),
        );
      }
      if (options.csv) {
        options.onResponse?.(response);
        return (await response.text()) as T;
      }
      try {
        return (await response.json()) as T;
      } catch (parseErr) {
        if (controller.signal.aborted) {
          throw parseErr;
        }
        throw new ApiError(
          502,
          lang === 'ar'
            ? 'الخادم رجّع رد غير متوقع. حاول مرة أخرى.'
            : 'The server returned an unexpected response. Please try again.',
        );
      }
    } catch (err) {
      if (err instanceof ApiError) {
        throw err;
      }
      const timedOut =
        controller.signal.aborted ||
        (err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError'));
      throw new ApiError(
        0,
        timedOut
          ? lang === 'ar'
            ? 'انتهت مهلة الاتصال بالخادم. حاول مجددًا.'
            : 'Request timed out. Please try again.'
          : lang === 'ar'
            ? 'تعذّر الاتصال بالخادم. تحقق من الإنترنت ثم حاول مجددًا.'
            : 'Unable to reach the server. Check your connection and try again.',
      );
    } finally {
      clearTimeout(timer);
    }
  };
}

export const statusLabels: Record<Lang, Record<'pending' | 'corrected' | 'approved', string>> = {
  en: { pending: 'Pending Review', corrected: 'Corrected', approved: 'Approved' },
  ar: { pending: 'قيد المراجعة', corrected: 'معدّل', approved: 'معتمد' },
};

export const labels = statusLabels.en;

export function errorMessage(error: unknown, lang: Lang = 'en'): string {
  if (error instanceof Error) {
    return error.message;
  }
  return lang === 'ar' ? 'حدث خطأ. حاول مرة أخرى.' : 'Something went wrong. Please try again.';
}
