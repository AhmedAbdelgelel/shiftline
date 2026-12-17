import { humanDay, statusLabels, timezone, type Lang } from '../../shared/client';

export type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

export interface Translations {
  isRTL: boolean;
  brand: string;
  loading: string;
  retry: string;
  close: string;
  today: string;
  previous: string;
  next: string;
  previousPage: string;
  nextPage: string;
  previousWeek: string;
  nextWeek: string;
  langToggleLabel: string;
  themeToLight: string;
  themeToDark: string;
  notificationsLabel: string;
  tabs: readonly [string, string, string, string];
  auth: {
    portalBadge: string;
    titles: Record<AuthMode, string>;
    subtitles: Record<AuthMode, string>;
    submit: Record<AuthMode, string>;
    submitting: string;
    nameLabel: string;
    namePlaceholder: string;
    emailLabel: string;
    emailPlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    showPassword: string;
    hidePassword: string;
    createAccount: string;
    forgotPassword: string;
    backToSignIn: string;
    nameRequiredError: string;
    nameMaxError: string;
    emailRequiredError: string;
    emailInvalidError: string;
    passwordRequiredError: string;
    minPasswordError: string;
    nameHint: string;
    emailHint: string;
    passwordLoginHint: string;
    passwordPolicyHint: string;
    fixFieldsPrompt: string;
    dismiss: string;
    missingResetConfig: string;
    passwordUpdateFailed: string;
    passwordUpdated: string;
    forgotSent: string;
    registerConfirm: string;
    registerSuccess: string;
    invalidResetLink: string;
    sessionRestoreError: string;
    sessionClearError: string;
  };
  clock: {
    greeting: (firstName: string) => string;
    refresh: string;
    stateBreak: string;
    stateWorking: string;
    stateTotal: string;
    stateReady: string;
    statusOffDuty: string;
    shiftProgress: (pct: number) => string;
    since: (time: string) => string;
    clockedOutSub: string;
    unitsSub: string;
    clockIn: string;
    clockInAgain: string;
    startBreak: string;
    endBreak: string;
    clockOut: string;
    todayShift: string;
    noShiftToday: string;
    planned: string;
    netWork: string;
    breakWarningBanner: (minWork: number, reqBreak: number) => string;
    breakRuleNote: (reqBreak: number, minWork: number) => string;
    breakLogged: (dur: string) => string;
    noticeClockIn: string;
    noticeBreakStart: string;
    noticeBreakEnd: string;
    noticeClockOut: string;
    noticeClockOutBreakWarn: string;
    confirmTitle: string;
    confirmBreakNote: string;
    confirmBtn: string;
    keepWorking: string;
  };
  shifts: {
    title: string;
    subtitle: string;
    selectedDay: string;
    noShiftOnDay: string;
    goToClock: string;
    upcomingTitle: string;
    emptyTitle: string;
    noUpcoming: string;
    weekRange: (fromLabel: string, toLabel: string) => string;
  };
  history: {
    title: string;
    day: string;
    week: string;
    now: string;
    totalWork: string;
    open: string;
    overtime: string;
    breakLabel: string;
    emptyTitle: string;
    empty: string;
    rangeTo: (fromLabel: string, toLabel: string) => string;
  };
  profile: {
    title: string;
    avatarAlt: string;
    roles: Record<'employee' | 'admin' | 'manager', string>;
    cairoZone: string;
    weeklyProgress: string;
    weeklyTarget: (hours: number) => string;
    viewWeeklyHistory: string;
    preferences: string;
    appearance: string;
    lightMode: string;
    darkMode: string;
    language: string;
    languageName: string;
    reminders: string;
    testReminder: string;
    signOut: string;
    signOutTitle: string;
    signOutMessage: string;
    cancel: string;
    confirmSignOut: string;
  };
  notifications: {
    title: string;
    empty: string;
    sendTest: string;
    testSentNative: string;
    testSentWeb: string;
    testSentInApp: string;
    testTitle: string;
    testBody: string;
    shiftSoonTitle: string;
    shiftSoonBody: (time: string, location: string) => string;
    breakDueTitle: string;
    breakDueBody: (reqBreak: number, minWork: number) => string;
    entryStatusTitle: (statusLabel: string) => string;
    entryStatusBody: (dayLabel: string, note?: string | null) => string;
    badgeLive: string;
    badgeNotice: string;
    badgeSchedule: string;
    badgeEntry: string;
  };
  statusLabels: Record<'pending' | 'corrected' | 'approved', string>;
  formatDay: (v: string) => string;
}

const en: Translations = {
  isRTL: false,
  brand: 'Shiftline',
  loading: 'Loading',
  retry: 'Retry',
  close: 'Close',
  today: 'Today',
  previous: 'Previous',
  next: 'Next',
  previousPage: 'Previous Page',
  nextPage: 'Next Page',
  previousWeek: 'Previous week',
  nextWeek: 'Next week',
  langToggleLabel: 'AR',
  themeToLight: 'Switch to light theme',
  themeToDark: 'Switch to dark theme',
  notificationsLabel: 'Notifications',
  tabs: ['Clock', 'Shifts', 'History', 'Profile'],
  auth: {
    portalBadge: 'Employee Workspace',
    titles: {
      login: 'Sign In',
      register: 'Create Account',
      forgot: 'Reset Password',
      reset: 'Set New Password',
    },
    subtitles: {
      login: 'Track your shifts, breaks, and attendance.',
      register: 'Create your Shiftline employee account.',
      forgot: 'Enter your email to receive a reset link.',
      reset: 'Choose a strong password for your account.',
    },
    submit: {
      login: 'Sign In',
      register: 'Create Account',
      forgot: 'Send Reset Link',
      reset: 'Save Password',
    },
    submitting: 'Submitting…',
    nameLabel: 'Full Name',
    namePlaceholder: 'Ahmed Mohamed',
    emailLabel: 'Email',
    emailPlaceholder: 'you@company.com',
    passwordLabel: 'Password',
    passwordPlaceholder: '••••••••',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    createAccount: 'Create Account',
    forgotPassword: 'Forgot Password?',
    backToSignIn: 'Back to Sign In',
    nameRequiredError: 'Please enter your full name (at least 2 characters).',
    nameMaxError: 'Full name must be 120 characters or fewer.',
    emailRequiredError: 'Please enter your email address.',
    emailInvalidError: 'Please enter a valid email address (e.g. name@company.com).',
    passwordRequiredError: 'Please enter your password.',
    minPasswordError: 'Use at least 8 characters.',
    nameHint: 'Required · 2–120 characters.',
    emailHint: 'Required · Valid email format (e.g. name@company.com).',
    passwordLoginHint: 'Required · At least 8 characters.',
    passwordPolicyHint: 'Required · 8–64 chars with uppercase, lowercase, number, and special character (e.g. !@#$).',
    fixFieldsPrompt: 'Please check the highlighted fields.',
    dismiss: 'Dismiss',
    missingResetConfig: 'Password recovery configuration is incomplete.',
    passwordUpdateFailed: 'Unable to update password.',
    passwordUpdated: 'Password updated. You can sign in now.',
    forgotSent: 'If this email is registered, a recovery link has been sent.',
    registerConfirm: 'Confirm your email address, then sign in.',
    registerSuccess: 'Account created. You can sign in now.',
    invalidResetLink: 'Invalid password recovery link.',
    sessionRestoreError: 'Could not restore saved session.',
    sessionClearError: 'Could not clear saved session.',
  },
  clock: {
    greeting: (firstName) => `Hello, ${firstName}`,
    refresh: 'Refresh',
    stateBreak: 'On Break',
    stateWorking: 'Working',
    stateTotal: 'Today Total',
    stateReady: 'Ready to Clock In',
    statusOffDuty: 'Off Duty',
    shiftProgress: (pct) => `${pct}% of planned shift`,
    since: (time) => `Since ${time}`,
    clockedOutSub: 'Clocked out',
    unitsSub: 'hr · min · sec',
    clockIn: 'Clock In',
    clockInAgain: 'Clock In Again',
    startBreak: 'Start Break',
    endBreak: 'End Break',
    clockOut: 'Clock Out',
    todayShift: "Today's Shift",
    noShiftToday: 'No shift scheduled today',
    planned: 'Planned',
    netWork: 'Net Work',
    breakWarningBanner: (minWork, reqBreak) =>
      `You reached ${minWork} min of work. Please take your ${reqBreak}-min break before clocking out.`,
    breakRuleNote: (reqBreak, minWork) =>
      `Take ${reqBreak} min after ${minWork % 60 ? minWork + " min" : minWork / 60 + " hours"} of work.`,
    breakLogged: (dur) => `Break logged: ${dur}`,
    noticeClockIn: 'Clocked in successfully.',
    noticeBreakStart: 'Break started.',
    noticeBreakEnd: 'Break ended. Back to work.',
    noticeClockOut: 'Clocked out and submitted for review.',
    noticeClockOutBreakWarn: 'Clocked out. Logged break was shorter than required.',
    confirmTitle: 'Confirm Clock Out',
    confirmBreakNote: 'A break compliance note will appear on today’s record.',
    confirmBtn: 'Confirm Clock Out',
    keepWorking: 'Keep Working',
  },
  shifts: {
    title: 'My Shifts',
    subtitle: 'Times shown in Cairo timezone',
    selectedDay: 'Selected Day',
    noShiftOnDay: 'No shift scheduled for this day',
    goToClock: 'Go to Clock',
    upcomingTitle: 'Upcoming Shifts',
    emptyTitle: 'No upcoming shifts',
    noUpcoming: 'No upcoming shifts scheduled',
    weekRange: (fromLabel, toLabel) => `${fromLabel} – ${toLabel}`,
  },
  history: {
    title: 'Attendance History',
    day: 'Day',
    week: 'Week',
    now: 'Now',
    totalWork: 'Total Work',
    open: 'Open',
    overtime: 'Overtime',
    breakLabel: 'Break',
    emptyTitle: 'No entries recorded',
    empty: 'No records found for this period',
    rangeTo: (fromLabel, toLabel) => `${fromLabel} – ${toLabel}`,
  },
  profile: {
    title: 'Profile',
    avatarAlt: 'Profile photo',
    roles: {
      employee: 'Employee',
      manager: 'Team Manager',
      admin: 'Administrator',
    },
    cairoZone: 'Cairo Time',
    weeklyProgress: 'Weekly Progress',
    weeklyTarget: (hours) => `Weekly Target · ${hours} hrs`,
    viewWeeklyHistory: 'View weekly history',
    preferences: 'Preferences',
    appearance: 'Appearance',
    lightMode: 'Light',
    darkMode: 'Dark',
    language: 'Language',
    languageName: 'English',
    reminders: 'Reminders',
    testReminder: 'Send Test Reminder',
    signOut: 'Sign Out',
    signOutTitle: 'Sign Out',
    signOutMessage: 'End your Shiftline session on this device?',
    cancel: 'Cancel',
    confirmSignOut: 'Sign Out',
  },
  notifications: {
    title: 'Notifications',
    empty: 'No new alerts right now',
    sendTest: 'Send Test Reminder',
    testSentNative: 'Test notification scheduled on your device.',
    testSentWeb: 'Browser test notification sent.',
    testSentInApp: 'Test reminder delivered to your notification center.',
    testTitle: 'Shiftline Reminder Check',
    testBody: 'Shift and break reminders are active and ready.',
    shiftSoonTitle: 'Upcoming Shift Reminder',
    shiftSoonBody: (time, location) => `Your shift starts at ${time} · ${location}.`,
    breakDueTitle: 'Break Due',
    breakDueBody: (reqBreak, minWork) =>
      `You passed ${minWork} min of work. A ${reqBreak}-min break is due.`,
    entryStatusTitle: (statusLabel) => `Entry ${statusLabel}`,
    entryStatusBody: (dayLabel, note) =>
      note ? `${dayLabel}: ${note}` : `Your entry for ${dayLabel} was updated.`,
    badgeLive: 'Action',
    badgeNotice: 'Test',
    badgeSchedule: 'Shift',
    badgeEntry: 'Record',
  },
  statusLabels: statusLabels.en,
  formatDay: (v) => humanDay(v, 'en'),
};

const ar: Translations = {
  isRTL: true,
  brand: 'شيفت لاين',
  loading: 'جارٍ التحميل',
  retry: 'إعادة المحاولة',
  close: 'إغلاق',
  today: 'اليوم',
  previous: 'السابق',
  next: 'التالي',
  previousPage: 'الصفحة السابقة',
  nextPage: 'الصفحة التالية',
  previousWeek: 'الأسبوع السابق',
  nextWeek: 'الأسبوع التالي',
  langToggleLabel: 'EN',
  themeToLight: 'التبديل إلى الوضع الفاتح',
  themeToDark: 'التبديل إلى الوضع الداكن',
  notificationsLabel: 'الإشعارات',
  tabs: ['الدوام', 'الورديات', 'السجل', 'حسابي'],
  auth: {
    portalBadge: 'مساحة الموظف',
    titles: {
      login: 'تسجيل الدخول',
      register: 'حساب جديد',
      forgot: 'استعادة كلمة المرور',
      reset: 'ضبط كلمة المرور',
    },
    subtitles: {
      login: 'تابع وردياتك واستراحاتك وسجل حضورك.',
      register: 'أنشئ حساب الموظف الخاص بك على شيفت لاين.',
      forgot: 'أدخل بريدك الإلكتروني لاستلام رابط الاستعادة.',
      reset: 'اختر كلمة مرور جديدة لحسابك.',
    },
    submit: {
      login: 'تسجيل الدخول',
      register: 'إنشاء الحساب',
      forgot: 'إرسال رابط الاستعادة',
      reset: 'حفظ كلمة المرور',
    },
    submitting: 'جارٍ الإرسال…',
    nameLabel: 'الاسم الكامل',
    namePlaceholder: 'أحمد محمد',
    emailLabel: 'البريد الإلكتروني',
    emailPlaceholder: 'you@company.com',
    passwordLabel: 'كلمة المرور',
    passwordPlaceholder: '••••••••',
    showPassword: 'إظهار كلمة المرور',
    hidePassword: 'إخفاء كلمة المرور',
    createAccount: 'حساب جديد',
    forgotPassword: 'نسيت كلمة المرور؟',
    backToSignIn: 'العودة للدخول',
    nameRequiredError: 'يرجى إدخال الاسم الكامل (حرفين على الأقل).',
    nameMaxError: 'الاسم الكامل يجب ألا يتجاوز 120 حرفًا.',
    emailRequiredError: 'يرجى إدخال البريد الإلكتروني.',
    emailInvalidError: 'يرجى إدخال بريد إلكتروني صحيح (مثال: name@company.com).',
    passwordRequiredError: 'يرجى إدخال كلمة المرور.',
    minPasswordError: 'استخدم 8 أحرف على الأقل.',
    nameHint: 'مطلوب · من 2 إلى 120 حرفًا.',
    emailHint: 'مطلوب · صيغة بريد صحيحة (مثال: name@company.com).',
    passwordLoginHint: 'مطلوب · 8 أحرف على الأقل.',
    passwordPolicyHint: 'مطلوب · 8–64 حرفًا تشمل حرفًا كبيرًا وصغيرًا ورقمًا ورمزًا خاصًا (مثل !@#$).',
    fixFieldsPrompt: 'يرجى مراجعة الحقول المحددة.',
    dismiss: 'إخفاء',
    missingResetConfig: 'إعداد استعادة كلمة المرور غير مكتمل.',
    passwordUpdateFailed: 'تعذّر تغيير كلمة المرور.',
    passwordUpdated: 'تم تحديث كلمة المرور. يمكنك الدخول الآن.',
    forgotSent: 'إذا كان البريد مسجلًا، سيصلك رابط الاستعادة.',
    registerConfirm: 'أكّد بريدك الإلكتروني ثم سجّل الدخول.',
    registerSuccess: 'تم إنشاء الحساب. يمكنك تسجيل الدخول الآن.',
    invalidResetLink: 'رابط الاستعادة غير صالح.',
    sessionRestoreError: 'تعذّر استعادة الجلسة المحفوظة.',
    sessionClearError: 'تعذّر مسح الجلسة المحفوظة.',
  },
  clock: {
    greeting: (firstName) => `أهلًا، ${firstName}`,
    refresh: 'تحديث',
    stateBreak: 'في استراحة',
    stateWorking: 'وقت العمل',
    stateTotal: 'صافي اليوم',
    stateReady: 'قبل الحضور',
    statusOffDuty: 'خارج العمل',
    shiftProgress: (pct) => `${pct}٪ من الوردية المخططة`,
    since: (time) => `منذ ${time}`,
    clockedOutSub: 'تم تسجيل الانصراف',
    unitsSub: 'ساعة · دقيقة · ثانية',
    clockIn: 'تسجيل الحضور',
    clockInAgain: 'تسجيل حضور جديد',
    startBreak: 'بدء استراحة',
    endBreak: 'إنهاء الاستراحة',
    clockOut: 'تسجيل الانصراف',
    todayShift: 'وردية اليوم',
    noShiftToday: 'لا توجد وردية مجدولة اليوم',
    planned: 'الموعد المخطط',
    netWork: 'صافي العمل',
    breakWarningBanner: (minWork, reqBreak) =>
      `أكملت ${minWork} دقيقة عمل. استكمل استراحتك (${reqBreak} دقيقة) قبل الانصراف.`,
    breakRuleNote: (reqBreak, minWork) =>
      `استراحة ${reqBreak} دقيقة بعد ${minWork % 60 ? minWork + " دقيقة" : minWork / 60 + " ساعات"} عمل.`,
    breakLogged: (dur) => `مدة الاستراحة في السجل ${dur}`,
    noticeClockIn: 'تم تسجيل الحضور.',
    noticeBreakStart: 'بدأت الاستراحة.',
    noticeBreakEnd: 'تم استئناف العمل.',
    noticeClockOut: 'تم إرسال السجل للمراجعة.',
    noticeClockOutBreakWarn: 'تم الانصراف. مدة الاستراحة أقل من المطلوب.',
    confirmTitle: 'تأكيد الانصراف',
    confirmBreakNote: 'سيظهر تنبيه الاستراحة في سجل اليوم.',
    confirmBtn: 'تأكيد الانصراف',
    keepWorking: 'العودة للدوام',
  },
  shifts: {
    title: 'وردياتي',
    subtitle: 'المواعيد بتوقيت القاهرة',
    selectedDay: 'اليوم المختار',
    noShiftOnDay: 'لا توجد وردية في هذا اليوم',
    goToClock: 'الانتقال إلى الدوام',
    upcomingTitle: 'الورديات التالية',
    emptyTitle: 'لا توجد ورديات قادمة',
    noUpcoming: 'لا توجد ورديات قادمة',
    weekRange: (fromLabel, toLabel) => `${fromLabel} إلى ${toLabel}`,
  },
  history: {
    title: 'سجل الدوام',
    day: 'اليوم',
    week: 'الأسبوع',
    now: 'الآن',
    totalWork: 'إجمالي العمل',
    open: 'مفتوح',
    overtime: 'إضافي',
    breakLabel: 'استراحة',
    emptyTitle: 'لا توجد سجلات',
    empty: 'لا يوجد سجل في الفترة المحددة',
    rangeTo: (fromLabel, toLabel) => `${fromLabel} إلى ${toLabel}`,
  },
  profile: {
    title: 'حسابي',
    avatarAlt: 'صورة الملف الشخصي',
    roles: {
      employee: 'موظف',
      manager: 'مدير فريق',
      admin: 'مدير النظام',
    },
    cairoZone: 'توقيت القاهرة',
    weeklyProgress: 'تقدّم الأسبوع',
    weeklyTarget: (hours) => `الهدف الأسبوعي · ${hours} ساعة`,
    viewWeeklyHistory: 'عرض سجل الأسبوع',
    preferences: 'التفضيلات',
    appearance: 'المظهر',
    lightMode: 'فاتح',
    darkMode: 'داكن',
    language: 'اللغة',
    languageName: 'العربية',
    reminders: 'التنبيهات',
    testReminder: 'اختبار التنبيه',
    signOut: 'تسجيل الخروج',
    signOutTitle: 'تسجيل الخروج',
    signOutMessage: 'إنهاء الجلسة على هذا الجهاز؟',
    cancel: 'إلغاء',
    confirmSignOut: 'خروج',
  },
  notifications: {
    title: 'الإشعارات',
    empty: 'لا توجد إشعارات جديدة حاليًا',
    sendTest: 'إرسال تنبيه تجريبي',
    testSentNative: 'تم جدولة تنبيه تجريبي على جهازك.',
    testSentWeb: 'تم إرسال تنبيه تجريبي للمتصفح.',
    testSentInApp: 'تم تسليم التنبيه التجريبي إلى مركز الإشعارات.',
    testTitle: 'اختبار تنبيهات شيفت لاين',
    testBody: 'تنبيهات الورديات والاستراحات مفعّلة وجاهزة.',
    shiftSoonTitle: 'تذكير ببدء الوردية',
    shiftSoonBody: (time, location) => `تبدأ ورديتك الساعة ${time} · ${location}.`,
    breakDueTitle: 'حان موعد الاستراحة',
    breakDueBody: (reqBreak, minWork) =>
      `تجاوزت ${minWork} دقيقة عمل. يُنصح بأخذ استراحة ${reqBreak} دقيقة.`,
    entryStatusTitle: (statusLabel) => `حالة السجل: ${statusLabel}`,
    entryStatusBody: (dayLabel, note) =>
      note ? `${dayLabel}: ${note}` : `تم تحديث سجل يوم ${dayLabel}.`,
    badgeLive: 'تنبيه',
    badgeNotice: 'تجربة',
    badgeSchedule: 'وردية',
    badgeEntry: 'سجل',
  },
  statusLabels: statusLabels.ar,
  formatDay: (v) => humanDay(v, 'ar'),
};

export function getTranslations(lang: Lang): Translations {
  return lang === 'ar' ? ar : en;
}

export function shortWeekday(dateStr: string, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
    timeZone: timezone,
    weekday: 'short',
  }).format(new Date(dateStr + 'T12:00:00Z'));
}

export function dayNumber(dateStr: string): string {
  return String(Number(dateStr.slice(8, 10)));
}
