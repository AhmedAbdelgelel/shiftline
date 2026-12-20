import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import {
  cairoDate,
  client,
  elapsed,
  errorMessage,
  expired,
  isValidEmail,
  move,
  query,
  secondsBetween,
  shortTime,
  validateStrongPassword,
  type Entry,
  type Items,
  type Lang,
  type Profile,
  type Session,
  type Shift,
} from '../shared/client';
import { ClockOutConfirmModal, NotificationsModal } from './src/components/Modals';
import {
  ActionButton,
  LoadingSkeleton,
  buildWeekDays,
  weekStart,
  type SkeletonVariant,
} from './src/components/UiParts';
import { getTranslations, type AuthMode, type Translations } from './src/i18n';
import {
  BellIcon,
  BrandMark,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  CloseIcon,
  HistoryIcon,
  MoonIcon,
  ProfileIcon,
  ShiftsIcon,
  SunIcon,
} from './src/icons';
import {
  buildInAppNotifications,
  clearScheduledReminders,
  configureNotifications,
  sendTestNotification,
  syncScheduledReminders,
  type AppNotification,
} from './src/notifications';
import { AuthScreen } from './src/screens/AuthScreen';
import { ClockTab } from './src/screens/ClockTab';
import { HistoryTab } from './src/screens/HistoryTab';
import { ProfileTab } from './src/screens/ProfileTab';
import { ShiftsTab } from './src/screens/ShiftsTab';
import { styles } from './src/styles';
import { getPalette, type ThemeMode } from './src/theme';

const SESSION_KEY = 'shiftline.session.v1';
const LEGACY_SESSION_KEY = 'waqt.session.v1';
const THEME_KEY = 'shiftline.theme.v1';
const LANG_KEY = 'shiftline.lang.v1';

function resolveApiBase(): string {
  const raw = process.env.EXPO_PUBLIC_API_URL ?? '';
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return raw.replace(
      /\/\/192\.168\.\d{1,3}\.\d{1,3}(?=[:/]|$)/,
      `//${window.location.hostname}`,
    );
  }
  return raw;
}

const API = resolveApiBase();

function readWebStorage(key: string): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    return window.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeWebStorage(key: string, value: string): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(key, value);
  } catch {}
}

async function saveSession(session: Session | null): Promise<void> {
  if (Platform.OS === 'web') return;
  if (session) {
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
  } else {
    await SecureStore.deleteItemAsync(SESSION_KEY);
    await SecureStore.deleteItemAsync(LEGACY_SESSION_KEY).catch(() => undefined);
  }
}

async function readSession(): Promise<Session | null> {
  if (Platform.OS === 'web') return null;
  const raw =
    (await SecureStore.getItemAsync(SESSION_KEY)) ??
    (await SecureStore.getItemAsync(LEGACY_SESSION_KEY));
  if (!raw) return null;
  const parsed = JSON.parse(raw) as Session;
  if (typeof parsed.accessToken !== 'string' || !Number.isFinite(parsed.expiresAt)) {
    return null;
  }
  if (!expired(parsed)) return parsed;
  // Keep expired accessToken if a refreshToken exists so startup can silently rotate the session.
  return typeof parsed.refreshToken === 'string' && parsed.refreshToken.length > 0 ? parsed : null;
}

async function savePreference(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    writeWebStorage(key, value);
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {}
}

async function readPreference(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return readWebStorage(key);
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

function getInitialTheme(): ThemeMode {
  return readWebStorage(THEME_KEY) === 'dark' ? 'dark' : 'light';
}

function getInitialLang(): Lang {
  return readWebStorage(LANG_KEY) === 'ar' ? 'ar' : 'en';
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ShiftlineApp />
    </SafeAreaProvider>
  );
}

function ShiftlineApp() {
  const [themeMode, setThemeMode] = useState<ThemeMode>(getInitialTheme);
  const [lang, setLang] = useState<Lang>(getInitialLang);
  const palette = useMemo(() => getPalette(themeMode), [themeMode]);
  const t: Translations = useMemo(() => getTranslations(lang), [lang]);
  const isRTL = t.isRTL;
  const rowDir = isRTL ? 'row-reverse' : 'row';
  const alignSide = isRTL ? 'right' : 'left';

  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [boot, setBoot] = useState(true);

  const [tab, setTab] = useState(0);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => { scroll.current?.scrollTo?.({y:0,animated:false}); }, [tab,session?.accessToken]);
  const [mode, setMode] = useState<AuthMode>('login');
  const [recovery, setRecovery] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
  }>({});

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!notice || !session) return;
    const timer = setTimeout(() => setNotice(''), 4500);
    return () => clearTimeout(timer);
  }, [notice,session]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const [shifts, setShifts] = useState<Shift[]>([]);
  const [items, setItems] = useState<Entry[]>([]);
  const [active, setActive] = useState<Entry | null>(null);
  const [date, setDate] = useState(cairoDate);
  const [selectedShiftDate, setSelectedShiftDate] = useState(cairoDate);
  const [weekly, setWeekly] = useState(true);
  const [historyPage, setHistoryPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [clock, setClock] = useState(Date.now);
  const [confirm, setConfirm] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [notifOpen, setNotifOpen] = useState(false);
  const [extraNotifications, setExtraNotifications] = useState<AppNotification[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const refreshVersion = useRef(0);
  const cookieScope = Platform.OS === 'web' ? ('user' as const) : undefined;
  const bootLangRef = useRef(lang);
  bootLangRef.current = lang;
  const restoreErrorRef = useRef(t.auth.sessionRestoreError);
  restoreErrorRef.current = t.auth.sessionRestoreError;

  useEffect(() => {
    configureNotifications();
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let mounted = true;
    void Promise.all([readPreference(THEME_KEY), readPreference(LANG_KEY)]).then(
      ([savedTheme, savedLang]) => {
        if (!mounted) return;
        if (savedTheme === 'light' || savedTheme === 'dark') {
          setThemeMode(savedTheme);
        }
        if (savedLang === 'en' || savedLang === 'ar') {
          setLang(savedLang);
        }
      },
    );
    return () => {
      mounted = false;
    };
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeMode((prev) => {
      const next: ThemeMode = prev === 'light' ? 'dark' : 'light';
      void savePreference(THEME_KEY, next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    let styleEl = document.getElementById('shiftline-web-theme') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'shiftline-web-theme';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `
      :root { color-scheme: ${themeMode}; }
      input:-webkit-autofill,
      input:-webkit-autofill:hover,
      input:-webkit-autofill:focus,
      input:-webkit-autofill:active {
        -webkit-box-shadow: 0 0 0 1000px ${palette.cardSubtle} inset !important;
        box-shadow: 0 0 0 1000px ${palette.cardSubtle} inset !important;
        -webkit-text-fill-color: ${palette.ink} !important;
        caret-color: ${palette.ink} !important;
        transition: background-color 99999s ease-in-out 0s;
      }
      input:focus { outline: none !important; }
    `;
  }, [palette.cardSubtle, palette.ink, themeMode]);

  const setLanguage = useCallback(
    (next: Lang) => {
      if (next === lang) return;
      void savePreference(LANG_KEY, next);
      setLang(next);
      setError('');
      setNotice('');
      setFieldErrors({});
    },
    [lang],
  );

  const toggleLanguage = useCallback(() => {
    setLanguage(lang === 'en' ? 'ar' : 'en');
  }, [lang, setLanguage]);

  const logout = useCallback(() => {
    refreshVersion.current++;
    if (Platform.OS === 'web') {
      void client(API, null, () => {}, fetch, bootLangRef.current, 'user')('/auth/logout', {
        method: 'POST',
      }).catch(() => undefined);
    } else if (session?.accessToken) {
      void client(API, session, () => {}, fetch, bootLangRef.current)('/auth/logout', {
        method: 'POST',
      }).catch(() => undefined);
    }
    setSession(null);
    setProfile(null);
    setTab(0);
    setMode('login');
    setRecovery('');
    setPassword('');
    setConfirm(false);
    setNotifOpen(false);
    setShifts([]);
    setItems([]);
    setActive(null);
    setLoading(false);
    setFieldErrors({});
    setExtraNotifications([]);
    setReadIds([]);
    setNotice('');
    setError('');
    void clearScheduledReminders();
    void saveSession(null).catch(() => setError(t.auth.sessionClearError));
  }, [session, t.auth.sessionClearError]);

  const api = useMemo(
    () => client(API, session, logout, fetch, lang, cookieScope),
    [session, logout, lang, cookieScope],
  );

  useEffect(() => {
    let live = true;
    if (Platform.OS === 'web') {
      client(API, null, () => {}, fetch, bootLangRef.current, 'user')<Profile>('/auth/me')
        .then((saved) => {
          if (!live) return;
          setSession({
            cookieAuth: true,
            expiresAt: saved.expiresAt ?? Math.floor(Date.now() / 1000) + 3600,
          });
          setProfile(saved);
        })
        .catch(() => undefined)
        .finally(() => {
          if (live) setBoot(false);
        });
      return () => {
        live = false;
      };
    }
    readSession()
      .then(
        async (saved) => {
          if (!live || !saved) return;
          if (!expired(saved)) {
            setSession(saved);
            return;
          }
          if (saved.refreshToken) {
            try {
              const rotated = await client(API, null, () => {}, fetch, bootLangRef.current)<Session>('/auth/refresh', {
                method: 'POST',
                body: { refreshToken: saved.refreshToken },
              });
              await saveSession(rotated);
              if (live) setSession(rotated);
            } catch {
              await saveSession(null);
            }
          }
        },
        () => {
          if (live) setError(restoreErrorRef.current);
        },
      )
      .finally(() => {
        if (live) setBoot(false);
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const handleResetUrl = (url: string | null | undefined) => {
      if (!url || (!url.startsWith('shiftline://reset') && !url.startsWith('waqt://reset'))) {
        return;
      }
      const hash = new URLSearchParams(url.split('#')[1] ?? '');
      const accessToken = hash.get('access_token')?.trim() ?? '';
      if (hash.get('type') === 'recovery' && accessToken.split('.').length === 3) {
        logout();
        setRecovery(accessToken);
        setMode('reset');
        setError('');
      } else {
        setError(t.auth.invalidResetLink);
      }
    };
    void Linking.getInitialURL().then(handleResetUrl);
    const subscription = Linking.addEventListener('url', (event) => handleResetUrl(event.url));
    return () => subscription.remove();
  }, [logout, t.auth.invalidResetLink]);

  useEffect(() => {
    if (!session) return;
    if (session.cookieAuth) {
      let active = true;
      const delay = Math.min(2147483647, Math.max(1000, session.expiresAt * 1000 - Date.now() - 30000));
      const timer = setTimeout(() => {
        client(API, null, logout, fetch, bootLangRef.current, 'user')<Profile>('/auth/me')
          .then((nextProfile) => {
            if (!active) return;
            setSession((prev) =>
              prev
                ? {
                    ...prev,
                    expiresAt: nextProfile.expiresAt ?? Math.floor(Date.now() / 1000) + 3600,
                  }
                : prev,
            );
            setProfile(nextProfile);
          })
          .catch(() => {
            if (active) logout();
          });
      }, delay);
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }
    if (expired(session)) {
      if (!session.cookieAuth && session.refreshToken) {
        let active = true;
        void client(API, null, () => {}, fetch, bootLangRef.current)<Session>('/auth/refresh', {
          method: 'POST',
          body: { refreshToken: session.refreshToken },
        })
          .then(async (rotated) => {
            await saveSession(rotated);
            if (active) setSession(rotated);
          })
          .catch(() => {
            if (active) logout();
          });
        return () => {
          active = false;
        };
      }
      logout();
      return;
    }
    const refreshDelay = Math.max(1000, session.expiresAt * 1000 - Date.now() - 30000);
    const timer = setTimeout(() => {
      if (!session.cookieAuth && session.refreshToken) {
        void client(API, null, () => {}, fetch, bootLangRef.current)<Session>('/auth/refresh', {
          method: 'POST',
          body: { refreshToken: session.refreshToken },
        })
          .then(async (rotated) => {
            await saveSession(rotated);
            setSession(rotated);
          })
          .catch(() => logout());
      } else {
        logout();
      }
    }, refreshDelay);
    return () => clearTimeout(timer);
  }, [session, logout]);

  useEffect(() => {
    if (!session) return;
    const timer = setInterval(() => setClock(Date.now()), active ? 1000 : 60000);
    return () => clearInterval(timer);
  }, [session, active]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [profile?.avatarUrl]);

  const here = clock + offset;
  const day = cairoDate(new Date(here));

  const from = useMemo(() => {
    if (tab === 2) return weekly ? weekStart(date) : date;
    if (tab === 3) return weekStart(day);
    return day;
  }, [tab, weekly, date, day]);

  const to = useMemo(() => {
    if (tab === 2 && weekly) return move(from, 6);
    if (tab === 3) return move(from, 6);
    return from;
  }, [tab, weekly, from]);

  const shiftRangeFrom = useMemo(() => {
    const currentWeek = weekStart(day);
    const selectedWeek = weekStart(selectedShiftDate);
    return selectedWeek < currentWeek ? selectedWeek : currentWeek;
  }, [day, selectedShiftDate]);

  const shiftRangeTo = useMemo(() => {
    const thirtyOut = move(day, 30);
    const selectedEnd = move(weekStart(selectedShiftDate), 6);
    return selectedEnd > thirtyOut ? selectedEnd : thirtyOut;
  }, [day, selectedShiftDate]);

  const refresh = useCallback(
    async (signal?: { cancelled: boolean }, background = false) => {
      if (!session) return;
      const version = ++refreshVersion.current;
      const isCurrent = () => version === refreshVersion.current && !signal?.cancelled;
      if (!background) {
        setLoading(true);
        setError('');
      }
      try {
        const [profileRes, shiftRes, entryRes] = await Promise.all([
          api<Profile>('/auth/me'),
          api<{ shifts: Shift[] }>(`/shifts/my?${query({ from: shiftRangeFrom, to: shiftRangeTo })}`),
          api<Items>(`/time-entries/my?${query({ from, to, page: tab === 2 ? historyPage : 1, limit: 20 })}`),
        ]);
        if (!isCurrent()) return;
        setProfile(profileRes);
        setShifts(shiftRes.shifts);
        setItems(entryRes.items);
        setTotal(entryRes.total);
        setActive(entryRes.active);
        setOffset(Date.parse(entryRes.serverTime) - Date.now());
        setClock(Date.now());
      } catch (err) {
        if (isCurrent() && !background) setError(errorMessage(err, lang));
      } finally {
        if (isCurrent()) setLoading(false);
      }
    },
    [session, api, shiftRangeFrom, shiftRangeTo, from, to, tab, historyPage, lang],
  );

  useEffect(() => {
    const signal = { cancelled: false };
    void refresh(signal);
    return () => {
      signal.cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (session && !session.cookieAuth && expired(session)) logout();
        else void refresh();
      }
    });
    return () => subscription.remove();
  }, [session, logout, refresh]);

  useEffect(() => {
    if (!session || !profile) return;
    void syncScheduledReminders({
      shifts,
      active,
      breakRule: profile.breakRule,
      lang,
      nowMs: Date.now() + offset,
    });
  }, [session, profile, shifts, active, lang, offset]);

  async function authenticate() {
    setError('');
    setNotice('');
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedName = name.trim();
    const nextFieldErrors: { name?: string; email?: string; password?: string } = {};

    if (mode === 'register') {
      if (trimmedName.length < 2) {
        nextFieldErrors.name = t.auth.nameRequiredError;
      } else if (trimmedName.length > 120) {
        nextFieldErrors.name = t.auth.nameMaxError;
      }
    }
    if (mode !== 'reset') {
      if (!trimmedEmail) nextFieldErrors.email = t.auth.emailRequiredError;
      else if (!isValidEmail(trimmedEmail)) nextFieldErrors.email = t.auth.emailInvalidError;
    }
    if (mode === 'register' || mode === 'reset') {
      const policyError = validateStrongPassword(password, lang);
      if (policyError) nextFieldErrors.password = policyError;
    } else if (mode === 'login') {
      if (!password) nextFieldErrors.password = t.auth.passwordRequiredError;
      else if (password.length < 8) nextFieldErrors.password = t.auth.minPasswordError;
    }

    setFieldErrors(nextFieldErrors);
    if (Object.keys(nextFieldErrors).length > 0) return;

    setBusy(true);
    try {
      if (mode === 'reset') {
        const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
        const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
        if (!url || !key || !recovery) throw new Error(t.auth.missingResetConfig);
        const response = await fetch(`${url}/auth/v1/user`, {
          method: 'PUT',
          headers: {
            apikey: key,
            Authorization: `Bearer ${recovery}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ password }),
        });
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null;
          const code = payload?.code ?? payload?.error_code;
          throw new Error(
            response.status === 401 || code === 'otp_expired' || code === 'bad_jwt'
              ? t.auth.invalidResetLink
              : t.auth.passwordUpdateFailed,
          );
        }
        setRecovery('');
        setMode('login');
        setPassword('');
        setFieldErrors({});
        setNotice(t.auth.passwordUpdated);
        return;
      }

      if (mode === 'forgot') {
        await api('/auth/forgot-password', { method: 'POST', body: { email: trimmedEmail } });
        setNotice(t.auth.forgotSent);
        return;
      }

      if (mode === 'register') {
        await api<{ requiresConfirmation: boolean }>('/auth/register', {
          method: 'POST',
          body: { email: trimmedEmail, name: trimmedName, password },
        });
        setMode('login');
        setFieldErrors({});
        setNotice(t.auth.registerSuccess);
        return;
      }

      const next = await api<Session>('/auth/login', {
        method: 'POST',
        body: { email: trimmedEmail, password },
      });
      await saveSession(next);
      setSession({
        ...next,
        ...(Platform.OS === 'web' ? { cookieAuth: true } : {}),
      });
      setPassword('');
      setFieldErrors({});
      setTab(0);
      setSelectedShiftDate(day);
    } catch (err) {
      setError(errorMessage(err, lang));
    } finally {
      setBusy(false);
    }
  }

  async function runClockAction(path: string, method: 'POST' | 'PATCH', message: string) {
    refreshVersion.current++;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const entry = await api<Entry>(path, { method });
      setActive(entry.clock_out ? null : entry);
      if (entry.clock_out) {
        setItems((prev) => [entry, ...prev.filter((item) => item.id !== entry.id)]);
      }
      setConfirm(false);
      setNotice(entry.breakWarning && entry.clock_out ? t.clock.noticeClockOutBreakWarn : message);
      void refresh(undefined, true);
    } catch (err) {
      setConfirm(false);
      setLoading(false);
      setError(errorMessage(err, lang));
      void refresh(undefined, true);
    } finally {
      setBusy(false);
    }
  }

  async function triggerTestReminder() {
    setError('');
    const result = await sendTestNotification(lang, (notification) => {
      setExtraNotifications((prev) => [notification, ...prev].slice(0, 5));
    });
    if (result.delivered === 'native') {
      setNotice(t.notifications.testSentNative);
      if (profile) {
        void syncScheduledReminders({
          shifts,
          active,
          breakRule: profile.breakRule,
          lang,
          nowMs: Date.now() + offset,
        });
      }
    } else if (result.delivered === 'web') {
      setNotice(t.notifications.testSentWeb);
    } else {
      setNotice(t.notifications.testSentInApp);
    }
  }

  const activeBreak = active?.breaks.find((item) => !item.end_at);
  const todayShift = shifts.find(
    (shift) => !shift.cancelled && cairoDate(new Date(shift.planned_start)) === day,
  );
  const worked = active
    ? elapsed(active, here)
    : items.reduce((sum, entry) => sum + entry.netSeconds, 0);
  const rule = profile?.breakRule;
  const breakSoFar =
    active?.breaks.reduce(
      (sum, item) => sum + secondsBetween(item.start_at, item.end_at ? Date.parse(item.end_at) : here),
      0,
    ) ?? 0;
  const warn =
    !!active &&
    !!rule &&
    worked >= rule.min_work_minutes * 60 &&
    breakSoFar < rule.required_break_minutes * 60;

  const dialSeconds = activeBreak ? secondsBetween(activeBreak.start_at, here) : worked;
  const plannedSeconds = todayShift
    ? Math.max(60, secondsBetween(todayShift.planned_start, Date.parse(todayShift.planned_end)))
    : 8 * 3600;
  const dialTargetSeconds = activeBreak
    ? Math.max(60, (rule?.required_break_minutes ?? 30) * 60)
    : plannedSeconds;
  const dialProgress = active || worked > 0 ? Math.min(1, dialSeconds / dialTargetSeconds) : 0;
  const shiftProgressPct = Math.min(100, Math.round((worked / Math.max(1, plannedSeconds)) * 100));

  const liveBadge = activeBreak
    ? { label: t.clock.stateBreak, bg: palette.amberBg, fg: palette.amber }
    : active
      ? { label: t.clock.stateWorking, bg: palette.greenBg, fg: palette.green }
      : { label: t.clock.statusOffDuty, bg: palette.segBg, fg: palette.muted };

  const hasClosedToday = items.some(
    (entry) => cairoDate(new Date(entry.clock_in)) === day && entry.clock_out,
  );

  const dialStateLabel = activeBreak
    ? t.clock.stateBreak
    : active
      ? t.clock.stateWorking
      : hasClosedToday
        ? t.clock.stateTotal
        : t.clock.stateReady;

  const dialSubtitle = active
    ? t.clock.since(shortTime(activeBreak?.start_at ?? active.clock_in))
    : hasClosedToday
      ? t.clock.clockedOutSub
      : t.clock.unitsSub;

  const selectHistoryDate = (nextDate: string) => {
    setDate(nextDate);
    setHistoryPage(1);
  };

  const computedNotifications = useMemo(
    () =>
      session
        ? buildInAppNotifications({
            shifts,
            active,
            items,
            breakRule: profile?.breakRule,
            lang,
            nowMs: here,
          })
        : [],
    [session, shifts, active, items, profile?.breakRule, lang, here],
  );

  const allNotifications = useMemo(() => {
    const merged = [...extraNotifications, ...computedNotifications];
    return merged.map((item) => ({
      ...item,
      unread: item.unread && !readIds.includes(item.id),
    }));
  }, [extraNotifications, computedNotifications, readIds]);

  const unreadCount = allNotifications.filter((item) => item.unread).length;

  const openNotifications = () => {
    setNotifOpen(true);
    setReadIds((prev) => {
      const ids = new Set(prev);
      allNotifications.forEach((item) => ids.add(item.id));
      return Array.from(ids);
    });
  };

  const shiftWeekStart = weekStart(selectedShiftDate);
  const shiftWeekDays = useMemo(() => buildWeekDays(shiftWeekStart), [shiftWeekStart]);
  const selectedDayShift = shifts.find(
    (shift) => !shift.cancelled && cairoDate(new Date(shift.planned_start)) === selectedShiftDate,
  );
  const upcomingShifts = useMemo(
    () =>
      shifts
        .filter((shift) => !shift.cancelled && Date.parse(shift.planned_end) > here)
        .filter((shift) => cairoDate(new Date(shift.planned_start)) > selectedShiftDate)
        .sort((left, right) => Date.parse(left.planned_start) - Date.parse(right.planned_start)),
    [shifts, here, selectedShiftDate],
  );

  const historyTotalSeconds = useMemo(
    () => items.reduce((sum, entry) => sum + entry.netSeconds, 0),
    [items],
  );

  const weeklyTargetSeconds = Math.max(1, (profile?.weekly_target_hours ?? 40) * 3600);
  const weeklyWorkedSeconds = useMemo(() => {
    const weekBegin = weekStart(day);
    const weekEnd = move(weekBegin, 6);
    const closedSum = items
      .filter((entry) => {
        const entryDay = cairoDate(new Date(entry.clock_in));
        return entryDay >= weekBegin && entryDay <= weekEnd && !!entry.clock_out;
      })
      .reduce((sum, entry) => sum + entry.netSeconds, 0);
    return closedSum + (active ? elapsed(active, here) : 0);
  }, [items, day, active, here]);
  const weeklyRatio = Math.min(1, weeklyWorkedSeconds / weeklyTargetSeconds);

  const PrevChevron = isRTL ? ChevronRightIcon : ChevronLeftIcon;
  const NextChevron = isRTL ? ChevronLeftIcon : ChevronRightIcon;

  const tabIcons = [
    (color: string) => <ClockIcon color={color} size={20} />,
    (color: string) => <ShiftsIcon color={color} size={20} />,
    (color: string) => <HistoryIcon color={color} size={20} />,
    (color: string) => <ProfileIcon color={color} size={20} />,
  ];

  const skeletonVariant: SkeletonVariant =
    tab === 1 ? 'shifts' : tab === 2 ? 'history' : tab === 3 ? 'profile' : 'clock';

  const getStatusStyle = (entry: Entry) => {
    if (!entry.clock_out) return { label: t.history.open, bg: palette.greenBg, fg: palette.green };
    if (entry.status === 'approved') {
      return { label: t.statusLabels.approved, bg: palette.greenBg, fg: palette.green };
    }
    if (entry.status === 'corrected') {
      return { label: t.statusLabels.corrected, bg: palette.correctedBg, fg: palette.correctedFg };
    }
    return { label: t.statusLabels.pending, bg: palette.amberBg, fg: palette.amber };
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.page }]} edges={['top', 'bottom']}>
      <View
        style={[
          styles.header,
          {
            flexDirection: rowDir,
            backgroundColor: palette.card,
            borderBottomColor: palette.line,
          },
        ]}
      >
        <View style={[styles.brandLockup, { flexDirection: rowDir, flexShrink:1, marginHorizontal:2 }]}>
          <BrandMark
            badgeBg={palette.brandBadgeBg}
            badgeFg={palette.brandBadgeFg}
            cursorColor={palette.brandCursor}
            size={28}
          />
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.brandText, { color: palette.ink,flexShrink:1 }]}>{t.brand}</Text>
        </View>

        <View style={[styles.headerActions, { flexDirection: rowDir }]}>
          {!!session && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.notificationsLabel}
              onPress={openNotifications}
              style={({ pressed }) => [
                styles.headerIconBtn,
                { backgroundColor: palette.card, borderColor: palette.line },
                pressed && { backgroundColor: palette.cardSubtle },
              ]}
            >
              <BellIcon color={palette.muted} size={17} />
              {unreadCount > 0 && (
                <View style={[styles.unreadDot, { backgroundColor: palette.primary }]}>
                  <Text style={styles.unreadDotText}>{unreadCount}</Text>
                </View>
              )}
            </Pressable>
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={themeMode === 'light' ? t.themeToDark : t.themeToLight}
            onPress={toggleTheme}
            style={({ pressed }) => [
              styles.headerIconBtn,
              { backgroundColor: palette.card, borderColor: palette.line },
              pressed && { backgroundColor: palette.cardSubtle },
            ]}
          >
            {themeMode === 'light' ? (
              <MoonIcon color={palette.muted} size={17} />
            ) : (
              <SunIcon color={palette.muted} size={17} />
            )}
          </Pressable>

          <View
            style={[
              styles.langGroup,
              { flexDirection: rowDir, backgroundColor: palette.segBg, borderColor: palette.line },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="EN"
              accessibilityState={{ selected: lang === 'en' }}
              onPress={() => setLanguage('en')}
              style={[
                styles.langSegment,
                lang === 'en' && { backgroundColor: palette.card },
              ]}
            >
              <Text style={[styles.langSegmentText, { color: lang === 'en' ? palette.ink : palette.muted }]}>
                EN
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="AR"
              accessibilityState={{ selected: lang === 'ar' }}
              onPress={() => setLanguage('ar')}
              style={[
                styles.langSegment,
                lang === 'ar' && { backgroundColor: palette.card },
              ]}
            >
              <Text style={[styles.langSegmentText, { color: lang === 'ar' ? palette.ink : palette.muted }]}>
                العربية
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      {!!error && (!session || !!profile) && (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          style={[
            styles.alertBox,
            {
              backgroundColor: palette.dangerBg,
              marginHorizontal: 16,
              marginTop: 6,
              borderColor: palette.danger,
            },
          ]}
        >
          <View style={[styles.between, { flexDirection: rowDir }]}>
            <Text style={[styles.alertText, styles.flex, { color: palette.danger, textAlign: alignSide }]}>
              {error}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.auth.dismiss}
              onPress={() => setError('')}
              style={styles.eyeBtn}
            >
              <CloseIcon color={palette.danger} size={15} />
            </Pressable>
          </View>
          {!!session && (
            <ActionButton
              compact
              palette={palette}
              id="retry-data"
              label={t.retry}
              disabled={loading}
              action={() => void refresh()}
            />
          )}
        </View>
      )}

        {!!session && !!notice && (
          <View
            accessibilityLiveRegion="polite"
            style={[styles.noticeBox, { backgroundColor: palette.pale, borderColor: palette.line }]}
          >
            <Text style={[styles.noticeText, { color: palette.accentInk, textAlign: alignSide }]}>
              {notice}
            </Text>
          </View>
        )}
      <ScrollView
        ref={scroll}
        style={[
          styles.flex,
          !session &&
            !boot &&
            Platform.OS === 'web' &&
            ({
              backgroundImage: `radial-gradient(65% 42% at 50% 0%, ${palette.pale}, transparent 72%)`,
            } as never),
        ]}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={!session && !boot ? styles.authContent : styles.content}
        refreshControl={
          session ? (
            <RefreshControl
              refreshing={loading}
              onRefresh={() => void refresh()}
              tintColor={palette.accentInk}
            />
          ) : undefined
        }
      >
        {boot ? (
          <LoadingSkeleton palette={palette} label={t.loading} variant="clock" />
        ) : !session ? (
          <AuthScreen
            mode={mode}
            name={name}
            email={email}
            password={password}
            fieldErrors={fieldErrors}
            busy={busy}
            palette={palette}
            t={t}
            isRTL={isRTL}
            alignSide={alignSide}
            onChangeName={(value) => {
              setName(value);
              if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
              if (error) setError('');
            }}
            onChangeEmail={(value) => {
              setEmail(value);
              if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
              if (error) setError('');
            }}
            onChangePassword={(value) => {
              setPassword(value);
              if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
              if (error) setError('');
            }}
            onSwitchMode={(nextMode) => {
              setMode(nextMode);
              setFieldErrors({});
              setNotice('');
              setError('');
            }}
            onSubmit={() => void authenticate()}
          />
        ) : loading && !profile ? (
          <LoadingSkeleton palette={palette} label={t.loading} variant={skeletonVariant} />
        ) : !profile && error ? (
          <View
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
            style={[
              styles.card,
              styles.emptyStateCard,
              { backgroundColor: palette.card, borderColor: palette.danger },
            ]}
          >
            <View
              style={[
                styles.emptyIconBadge,
                { backgroundColor: palette.dangerBg, borderColor: palette.danger },
              ]}
            >
              <CloseIcon color={palette.danger} size={20} />
            </View>
            <Text style={[styles.alertText, styles.emptyCentered, { color: palette.danger }]}>
              {error}
            </Text>
            <ActionButton
              compact
              primary
              palette={palette}
              id="retry-data"
              label={t.retry}
              disabled={loading}
              action={() => void refresh()}
            />
          </View>
        ) : (
          profile && (
            <View style={styles.stack}>
              {tab === 0 && (
                <ClockTab
                  profile={profile}
                  day={day}
                  items={items}
                  active={active}
                  activeBreak={activeBreak}
                  todayShift={todayShift}
                  worked={worked}
                  breakSoFar={breakSoFar}
                  warn={warn}
                  rule={rule}
                  dialStateLabel={dialStateLabel}
                  dialSeconds={dialSeconds}
                  dialSubtitle={dialSubtitle}
                  dialProgress={dialProgress}
                  shiftProgressPct={shiftProgressPct}
                  liveBadge={liveBadge}
                  loading={loading}
                  busy={busy}
                  palette={palette}
                  t={t}
                  rowDir={rowDir}
                  alignSide={alignSide}
                  onRefresh={() => void refresh()}
                  onClockIn={() =>
                    void runClockAction('/time-entries/clock-in', 'POST', t.clock.noticeClockIn)
                  }
                  onOpenConfirmClockOut={() => setConfirm(true)}
                  onStartBreak={(entryId) =>
                    void runClockAction(
                      `/time-entries/${entryId}/breaks`,
                      'POST',
                      t.clock.noticeBreakStart,
                    )
                  }
                  onEndBreak={(breakId) =>
                    void runClockAction(`/breaks/${breakId}/end`, 'PATCH', t.clock.noticeBreakEnd)
                  }
                />
              )}

              {tab === 1 && (
                <ShiftsTab
                  day={day}
                  selectedShiftDate={selectedShiftDate}
                  shiftWeekDays={shiftWeekDays}
                  shifts={shifts}
                  selectedDayShift={selectedDayShift}
                  upcomingShifts={upcomingShifts}
                  loading={loading}
                  lang={lang}
                  palette={palette}
                  t={t}
                  rowDir={rowDir}
                  alignSide={alignSide}
                  PrevChevron={PrevChevron}
                  NextChevron={NextChevron}
                  onSelectDate={setSelectedShiftDate}
                  onGoToClock={() => setTab(0)}
                />
              )}

              {tab === 2 && (
                <HistoryTab
                  day={day}
                  date={date}
                  from={from}
                  to={to}
                  weekly={weekly}
                  historyPage={historyPage}
                  total={total}
                  historyTotalSeconds={historyTotalSeconds}
                  items={items}
                  loading={loading}
                  palette={palette}
                  t={t}
                  isRTL={isRTL}
                  rowDir={rowDir}
                  alignSide={alignSide}
                  PrevChevron={PrevChevron}
                  NextChevron={NextChevron}
                  getStatusStyle={getStatusStyle}
                  onSetWeekly={(nextWeekly) => {
                    setWeekly(nextWeekly);
                    setHistoryPage(1);
                  }}
                  onSelectHistoryDate={selectHistoryDate}
                  onSetPage={setHistoryPage}
                />
              )}

              {tab === 3 && (
                <ProfileTab
                  profile={profile}
                  avatarFailed={avatarFailed}
                  weeklyWorkedSeconds={weeklyWorkedSeconds}
                  weeklyRatio={weeklyRatio}
                  themeMode={themeMode}
                  palette={palette}
                  t={t}
                  rowDir={rowDir}
                  alignSide={alignSide}
                  NextChevron={NextChevron}
                  onAvatarError={() => setAvatarFailed(true)}
                  onOpenWeeklyHistory={() => {
                    setTab(2);
                    setWeekly(true);
                    setDate(day);
                    setHistoryPage(1);
                  }}
                  onToggleTheme={toggleTheme}
                  onToggleLanguage={toggleLanguage}
                  onTriggerTestReminder={() => void triggerTestReminder()}
                  onLogout={logout}
                />
              )}
            </View>
          )
        )}

        {!session && !!notice && (
          <View
            accessibilityLiveRegion="polite"
            style={[styles.noticeBox, { backgroundColor: palette.pale, borderColor: palette.line }]}
          >
            <Text style={[styles.noticeText, { color: palette.accentInk, textAlign: alignSide }]}>
              {notice}
            </Text>
          </View>
        )}
      </ScrollView>

      {!!session && (
        <View
          style={[
            styles.nav,
            {
              flexDirection: rowDir,
              backgroundColor: palette.card,
              borderTopColor: palette.line,
            },
          ]}
        >
          {t.tabs.map((label, index) => {
            const selected = tab === index;
            const iconColor = selected ? palette.accentInk : palette.muted;
            return (
              <Pressable
                key={label}
                testID={`tab-${index}`}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => {
                  setTab(index);
                  setNotice('');
                  setError('');
                }}
                style={styles.navItem}
              >
                <View
                  style={[
                    styles.navIndicator,
                    { backgroundColor: selected ? palette.pale : 'transparent' },
                  ]}
                >
                  {tabIcons[index](iconColor)}
                </View>
                <Text
                  style={[
                    styles.navLabel,
                    { color: iconColor, fontWeight: selected ? '700' : '500' },
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <ClockOutConfirmModal
        visible={confirm}
        worked={worked}
        warn={warn}
        busy={busy}
        palette={palette}
        t={t}
        rowDir={rowDir}
        alignSide={alignSide}
        onConfirm={() =>
          void runClockAction('/time-entries/clock-out', 'POST', t.clock.noticeClockOut)
        }
        onClose={() => setConfirm(false)}
      />

      <NotificationsModal
        visible={notifOpen}
        notifications={allNotifications}
        palette={palette}
        t={t}
        rowDir={rowDir}
        alignSide={alignSide}
        onTriggerTest={() => void triggerTestReminder()}
        onClose={() => setNotifOpen(false)}
      />
    </SafeAreaView>
  );
}
