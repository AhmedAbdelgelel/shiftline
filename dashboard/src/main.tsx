import {createRoot} from 'react-dom/client';
import {useCallback,useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {
  cairoDate,
  client,
  errorMessage,
  expired,
  isValidEmail,
  query,
  shortTime,
  type Api,
  type Entry,
  type Items,
  type Lang,
  type Plan,
  type Profile,
  type Report,
  type Session,
} from '../../shared/client';
import './style.css';
import {applyLang,applyTheme,dict,loadLang,loadTheme,saveLang,saveTheme,type Theme} from './i18n';
import {Icon} from './icons';
import {Button,DayPicker,StateBox,useData} from './components';
import {DailyAttendance} from './DailyAttendance';
import {RecordsView} from './RecordsView';
import {PlannerView} from './PlannerView';
import {ReportsView} from './ReportsView';
import {DashboardDialog,type ShiftDialogState,type ShiftInfoState} from './Dialogs';
import {HeaderBar,type LiveAlert} from './HeaderBar';
import {LoginView} from './LoginView';
import {Sidebar} from './Sidebar';
import {useSupabaseRealtime,type RealtimeEventInfo} from './realtime';

const base = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
const today = () => cairoDate();

function App() {
  const [lang, setLang] = useState<Lang>(loadLang);
  const [theme, setTheme] = useState<Theme>(loadTheme);

  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loginError, setLoginError] = useState('');
  const [emailErr, setEmailErr] = useState('');
  const [pwdErr, setPwdErr] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [boot, setBoot] = useState(true);

  const [screen, setScreen] = useState(0);
  const [revision, refresh] = useState(0);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [day, setDay] = useState(today);
  const [employee, setEmployee] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [period, setPeriod] = useState('week');
  const [week, setWeek] = useState(today);

  const [detail, setDetail] = useState<Entry | null>(null);
  const [shiftInfo, setShiftInfo] = useState<ShiftInfoState | null>(null);
  const [edit, setEdit] = useState(false);
  const [shiftDialog, setShift] = useState<ShiftDialogState | null>(null);
  const [cancelShift, setCancelShift] = useState(false);

  const [notifOpen, setNotifOpen] = useState(false);
  const [liveAlerts, setLiveAlerts] = useState<LiveAlert[]>([]);

  const dialog = useRef<HTMLDialogElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const lastMutationAt = useRef(0);

  const t = dict[lang];
  const reload = useCallback(() => refresh(n => n + 1), []);

  useEffect(() => {
    applyLang(lang);
    saveLang(lang);
  }, [lang]);

  useEffect(() => {
    applyTheme(theme);
    saveTheme(theme);
  }, [theme]);

  const logout = useCallback(() => {
    void client(base, null, () => {}, fetch, lang, 'admin')('/auth/logout', {method: 'POST'}).catch(() => undefined);
    setSession(null);
    setProfile(null);
    setDetail(null);
    setShiftInfo(null);
    setShift(null);
    setNotifOpen(false);
    setLiveAlerts([]);
  }, [lang]);

  useEffect(() => {
    let active = true;
    client(base, null, () => {}, fetch, loadLang(), 'admin')<Profile>('/auth/me')
      .then(nextProfile => {
        if (!active) return;
        if (nextProfile.role === 'employee') {
          void client(base, null, () => {}, fetch, loadLang(), 'admin')('/auth/logout', {method: 'POST'}).catch(
            () => undefined
          );
          return;
        }
        setSession({
          cookieAuth: true,
          expiresAt: nextProfile.expiresAt ?? Math.floor(Date.now() / 1000) + 3600,
        });
        setProfile(nextProfile);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setBoot(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const api: Api = useMemo(() => client(base, session, logout, fetch, lang, 'admin'), [session, logout, lang]);

  const report = useData<Report>(
    api,
    profile && (screen === 0 || screen === 3)
      ? '/reports/summary?' +
          query({
            date: day,
            period: screen === 0 ? 'week' : period,
            employeeId: screen === 3 ? employee : '',
          })
      : null,
    revision,
    lang
  );

  const plan = useData<Plan>(
    api,
    profile
      ? '/shifts?' +
          query({
            week: screen === 0 ? day : week,
            employeeId: screen === 2 ? employee : '',
          })
      : null,
    revision,
    lang
  );

  const items = useData<Items>(
    api,
    profile && (screen === 0 || screen === 1)
      ? '/time-entries?' +
          query({
            date: screen === 0 ? day : day || undefined,
            employeeId: screen === 0 ? '' : employee,
            status: screen === 0 ? '' : status,
            page: screen === 0 ? 1 : page,
            limit: screen === 0 ? 100 : 12,
          })
      : null,
    revision,
    lang
  );

  const pendingBadge = useData<Items>(
    api,
    profile ? '/time-entries?' + query({status: 'pending', page: 1, limit: 8}) : null,
    revision,
    lang
  );

  const employees = plan.data?.employees ?? [];
  const employeeName = useCallback(
    (id: string) => employees.find(member => member.id === id)?.name ?? t.common.employeeFallback,
    [employees, t.common.employeeFallback]
  );

  const handleRealtimeEvent = useCallback(
    (ev: RealtimeEventInfo) => {
      reload();
      const who = ev.userId ? employees.find(member => member.id === ev.userId)?.name : undefined;
      const text = ev.table === 'breaks' ? t.header.liveEventBreak(who) : t.header.liveEventEntry(who);
      setLiveAlerts(prev => [
        {
          id: `${ev.table}-${ev.timestamp}-${Math.random().toString(36).slice(2, 7)}`,
          text,
          time: shortTime(ev.timestamp),
          entryId: ev.entryId,
        },
        ...prev.slice(0, 9),
      ]);
      if (Date.now() - lastMutationAt.current > 2500) {
        setNotice(who ? `${t.header.liveToast} · ${who}` : t.header.liveToast);
      }
    },
    [employees, reload, t.header]
  );

  const {connected: realtimeConnected} = useSupabaseRealtime(session, !!profile, handleRealtimeEvent);
  useEffect(() => {
    if (realtimeConnected) reload();
  }, [realtimeConnected, reload]);

  const showing = !!detail || !!shiftInfo || !!shiftDialog;

  useEffect(() => {
    const node = dialog.current;
    if (showing && !node?.open) node?.showModal();
    if (!showing && node?.open) node.close();
  }, [showing, profile]);

  useEffect(() => {
    if (!notifOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [notifOpen]);

  useEffect(() => {
    if (!session) return;
    if (session.cookieAuth) {
      let active = true;
      const delay = Math.min(2147483647, Math.max(1000, session.expiresAt * 1000 - Date.now() - 30000));
      const timer = setTimeout(() => {
        client(base, null, logout, fetch, loadLang(), 'admin')<Profile>('/auth/me')
          .then(nextProfile => {
            if (!active) return;
            if (nextProfile.role === 'employee') {
              logout();
              return;
            }
            setSession(prev =>
              prev
                ? {
                    ...prev,
                    expiresAt: nextProfile.expiresAt ?? Math.floor(Date.now() / 1000) + 3600,
                  }
                : prev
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
      logout();
      return;
    }
    const timer = setTimeout(logout, Math.min(2147483647, session.expiresAt * 1000 - Date.now()));
    return () => clearTimeout(timer);
  }, [session, logout]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4200);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!profile) return;
    const timer = setInterval(() => {
      if (!document.hidden && !showing) refresh(n => n + 1);
    }, 45000);
    return () => clearInterval(timer);
  }, [profile, showing]);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginError('');
    const form = new FormData(event.currentTarget);
    const rawEmail = String(form.get('email') ?? '').trim();
    const rawPassword = String(form.get('password') ?? '');
    let nextEmailErr = '';
    let nextPwdErr = '';
    if (!rawEmail) nextEmailErr = t.auth.emailRequired;
    else if (!isValidEmail(rawEmail)) nextEmailErr = t.auth.emailInvalid;
    if (!rawPassword) nextPwdErr = t.auth.passwordRequired;
    else if (rawPassword.length < 8) nextPwdErr = t.auth.minPassword;
    setEmailErr(nextEmailErr);
    setPwdErr(nextPwdErr);
    if (nextEmailErr || nextPwdErr) {
      const input = event.currentTarget.elements.namedItem(nextEmailErr ? 'email' : 'password');
      if (input instanceof HTMLInputElement) input.focus();
      return;
    }

    setBusy(true);
    try {
      const nextSession = await api<Session>('/auth/login', {
        method: 'POST',
        body: {email: rawEmail.toLowerCase(), password: rawPassword},
      });
      const nextProfile = await client(base, nextSession, logout, fetch, lang, 'admin')<Profile>('/auth/me');
      if (nextProfile.role === 'employee') {
        await client(base, nextSession, () => {}, fetch, lang, 'admin')('/auth/logout', {method: 'POST'}).catch(
          () => undefined
        );
        throw new Error(t.auth.managersOnly);
      }
      setSession({
        cookieAuth: true,
        expiresAt: nextProfile.expiresAt ?? nextSession.expiresAt,
      });
      setProfile(nextProfile);

    } catch (err) {
      setLoginError(errorMessage(err, lang));
    } finally {
      setBusy(false);
    }
  }

  async function mutation(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    lastMutationAt.current = Date.now();
    try {
      await work();
      lastMutationAt.current = Date.now();
      reload();
    } catch (err) {
      setError(errorMessage(err, lang));
    } finally {
      setBusy(false);
    }
  }

  function navigate(index: number) {
    setScreen(index);
    setEmployee('');
    setStatus('');
    setPage(1);
    setDay(index === 1 ? '' : today());
    setError('');
  }

  function changeLanguage(next: Lang) {
    if (next === lang) return;
    setLang(next);
    setLoginError('');
    setEmailErr('');
    setPwdErr('');
    setNotice('');
    setError('');
    setLiveAlerts([]);
  }

  function close() {
    setDetail(null);
    setShiftInfo(null);
    setShift(null);
    setEdit(false);
    setCancelShift(false);
    setError('');
  }

  function openEntry(entry: Entry) {
    setError('');
    setShiftInfo(null);
    setShift(null);
    setDetail(entry);
    setEdit(false);
    setNotifOpen(false);
  }

  function approveEntry(id: string) {
    void mutation(async () => {
      await api('/time-entries/' + id + '/approve', {method: 'PATCH'});
      close();
      setNotice(t.notices.approved);
    });
  }

  function forceCloseEntry(id: string, body: {clock_out: string; correction_note: string}) {
    void mutation(async () => {
      const updated = await api<Entry>('/time-entries/' + id + '/force-close', {method: 'POST', body});
      setDetail(updated);
      setNotice(t.notices.forceClosed);
    });
  }

  function saveCorrection(id: string, body: {clock_in: string; clock_out: string; correction_note: string}) {
    void mutation(async () => {
      const updated = await api<Entry>('/time-entries/' + id, {method: 'PATCH', body});
      setDetail(updated);
      setEdit(false);
      setNotice(t.notices.correctionSaved);
    });
  }

  function saveShift(body: {user_id?: string; location: string; planned_start: string; planned_end: string}, shiftId?: string) {
    void mutation(async () => {
      await api(shiftId ? '/shifts/' + shiftId : '/shifts', {
        method: shiftId ? 'PATCH' : 'POST',
        body,
      });
      close();
      setNotice(t.notices.shiftSaved);
    });
  }

  function cancelShiftStep() {
    if (!shiftDialog?.shift) return;
    if (!cancelShift) {
      setCancelShift(true);
      return;
    }
    const id = shiftDialog.shift.id;
    void mutation(async () => {
      await api('/shifts/' + id, {method: 'PATCH', body: {cancelled: true}});
      close();
      setNotice(t.notices.shiftCancelled);
    });
  }

  function exportCsv() {
    void mutation(async () => {
      let filename = 'shiftline-report.csv';
      const data = await api<string>('/reports/export?' + query({date: day, period, employeeId: employee}), {
        csv: true,
        onResponse: response => {
          const match = /filename="?([^";]+)"?/i.exec(response.headers?.get?.('content-disposition') ?? '');
          if (match) filename = match[1];
        },
      });
      const csv = data.startsWith('\ufeff') ? data : '\ufeff' + data;
      const href = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
      const anchor = document.createElement('a');
      anchor.href = href;
      anchor.download = filename;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(href), 1500);
      setNotice(t.notices.csvReady);
    });
  }

  const themeButton = (
    <button
      type="button"
      onClick={() => setTheme(prev => (prev === 'light' ? 'dark' : 'light'))}
      aria-label={theme === 'dark' ? t.header.lightMode : t.header.darkMode}
      title={theme === 'dark' ? t.header.lightMode : t.header.darkMode}
      className="grid h-9 w-9 place-items-center rounded-[9px] border border-line bg-card text-muted hover:bg-hover hover:text-ink"
    >
      <Icon name={theme === 'dark' ? 'Sun' : 'Moon'} className="h-[17px] w-[17px]" />
    </button>
  );

  const langSwitcher = (
    <div
      role="group"
      aria-label={t.header.language}
      className="inline-flex h-9 items-center rounded-[10px] border border-line bg-control p-0.5 text-xs font-semibold"
    >
      <button
        type="button"
        aria-pressed={lang === 'en'}
        onClick={() => changeLanguage('en')}
        className={`h-7 rounded-[8px] px-2.5 transition-colors ${
          lang === 'en' ? 'bg-card text-ink shadow-2xs' : 'text-muted hover:text-ink'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        aria-pressed={lang === 'ar'}
        onClick={() => changeLanguage('ar')}
        className={`h-7 rounded-[8px] px-2.5 transition-colors ${
          lang === 'ar' ? 'bg-card text-ink shadow-2xs' : 'text-muted hover:text-ink'
        }`}
      >
        العربية
      </button>
    </div>
  );

  if (boot) {
    return <div className="min-h-screen bg-bg" />;
  }

  if (!profile) {
    return (
      <LoginView
        lang={lang}
        busy={busy}
        showPwd={showPwd}
        emailErr={emailErr}
        pwdErr={pwdErr}
        loginError={loginError}
        themeButton={themeButton}
        langSwitcher={langSwitcher}
        onTogglePwd={() => setShowPwd(visible => !visible)}
        onClearEmailErr={() => setEmailErr('')}
        onClearPwdErr={() => setPwdErr('')}
        onClearLoginErr={() => setLoginError('')}
        onSubmit={login}
      />
    );
  }

  const todayDate = today();
  const pendingCount = pendingBadge.data?.total ?? 0;
  const pendingEntries = pendingBadge.data?.items ?? [];
  const dayItems = items.data?.items ?? [];
  const breakWarnings = dayItems.filter(entry => entry.breakWarning);
  const anyLoading = items.loading || report.loading || plan.loading;

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[76px_1fr] xl:grid-cols-[256px_minmax(0,1fr)]">
      <Sidebar
        lang={lang}
        profile={profile}
        screen={screen}
        pendingCount={pendingCount}
        onNavigate={navigate}
        onSignOut={logout}
      />

      <main className="min-w-0">
        <HeaderBar
          lang={lang}
          anyLoading={anyLoading}
          notifOpen={notifOpen}
          notifRef={notifRef}
          liveAlerts={liveAlerts}
          pendingCount={pendingCount}
          pendingEntries={pendingEntries}
          breakWarnings={breakWarnings}
          dayItems={dayItems}
          employeeName={employeeName}
          themeButton={themeButton}
          langSwitcher={langSwitcher}
          onToggleNotif={() => setNotifOpen(open => !open)}
          onClearAlerts={() => setLiveAlerts([])}
          onOpenEntry={openEntry}
          onGoHomeFromAlert={() => {
            setScreen(0);
            setNotifOpen(false);
          }}
          onReload={reload}
        />

        <article className="mx-auto grid w-full min-w-0 max-w-[1600px] gap-5 p-4 md:p-5 lg:px-7 lg:py-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">{t.screens[screen]}</h1>
              {t.screenSubtitles[screen] && <p className="mt-1 text-sm text-muted">{t.screenSubtitles[screen]}</p>}
            </div>

            {screen === 0 && <DayPicker value={day} onChange={setDay} lang={lang} />}
            {screen === 1 && (
              <Button
                onclick={() => {
                  setStatus('pending');
                  setPage(1);
                }}
              >
                <Icon name="ListFilter" className="h-4 w-4" />
                {t.records.pendingReviewBtn}
              </Button>
            )}
            {screen === 2 && (
              <Button
                variant="primary"
                onclick={() => setShift({date: week, employee: employee || plan.data?.employees[0]?.id || ''})}
              >
                <Icon name="Plus" className="h-4 w-4" />
                {t.planner.newShift}
              </Button>
            )}
            {screen === 3 && (
              <Button variant="primary" onclick={exportCsv} disabled={busy || report.loading || !report.data?.rows.length}>
                <Icon name="Download" className="h-4 w-4" />
                {t.reports.exportCsv}
              </Button>
            )}
          </div>

          {error && !showing && (
            <p
              role="alert"
              className="rounded-[11px] px-4 py-3 text-sm"
              style={{backgroundColor: 'var(--sl-alert-bg)', color: 'var(--sl-alert-text)'}}
            >
              {error}
            </p>
          )}

          {screen === 0 && (
            <StateBox resource={items} retry={reload} lang={lang} variant="daily">
              {(data, loading) => (
                <DailyAttendance
                  focusDay={day}
                  today={todayDate}
                  lang={lang}
                  refreshing={loading || report.loading || plan.loading}
                  report={report.data}
                  plan={plan.data}
                  items={data}
                  onSelectDay={setDay}
                  onSelectEntry={openEntry}
                  onSelectShift={(shift, emp, delayed) => {
                    setError('');
                    setDetail(null);
                    setShiftInfo({shift, employee: emp, delayed});
                  }}
                  onOpenReports={() => {
                    setPeriod('week');
                    setScreen(3);
                  }}
                />
              )}
            </StateBox>
          )}

          {screen === 1 && (
            <StateBox resource={items} retry={reload} lang={lang} variant="records">
              {(data, loading) => (
                <RecordsView
                  data={data}
                  lang={lang}
                  refreshing={loading}
                  employees={employees}
                  shifts={plan.data?.shifts ?? []}
                  employee={employee}
                  day={day}
                  status={status}
                  page={page}
                  onEmployee={value => {
                    setEmployee(value);
                    setPage(1);
                  }}
                  onDay={value => {
                    setDay(value);
                    setPage(1);
                  }}
                  onStatus={value => {
                    setStatus(value);
                    setPage(1);
                  }}
                  onClearFilters={() => {
                    setEmployee('');
                    setDay('');
                    setStatus('');
                    setPage(1);
                  }}
                  onPage={setPage}
                  onSelectEntry={openEntry}
                />
              )}
            </StateBox>
          )}

          {screen === 2 && (
            <StateBox resource={plan} retry={reload} lang={lang} variant="planner">
              {(planData, loading) => (
                <PlannerView
                  plan={planData}
                  lang={lang}
                  refreshing={loading}
                  week={week}
                  today={todayDate}
                  employee={employee}
                  onEmployee={setEmployee}
                  onWeek={setWeek}
                  onEditShift={arg => {
                    setError('');
                    setCancelShift(false);
                    setShift(arg);
                  }}
                />
              )}
            </StateBox>
          )}

          {screen === 3 && (
            <StateBox resource={report} retry={reload} lang={lang} variant="reports">
              {(reportData, loading) => (
                <ReportsView
                  report={reportData}
                  lang={lang}
                  refreshing={loading}
                  employees={employees}
                  employee={employee}
                  day={day}
                  period={period}
                  onEmployee={setEmployee}
                  onDay={setDay}
                  onPeriod={setPeriod}
                />
              )}
            </StateBox>
          )}
        </article>
      </main>

      {notice && (
        <div
          role="status"
          className="toast-enter fixed bottom-6 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-[13px] px-5 py-3 text-sm font-medium shadow-lg"
          style={{backgroundColor: 'var(--sl-toast-bg)', color: 'var(--sl-toast-text)'}}
        >
          <Icon name="CheckCircle2" className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{notice}</span>
        </div>
      )}

      <DashboardDialog
        dialogRef={dialog}
        lang={lang}
        detail={detail}
        shiftInfo={shiftInfo}
        shiftDialog={shiftDialog}
        edit={edit}
        cancelShift={cancelShift}
        busy={busy}
        error={error}
        employees={employees}
        shifts={plan.data?.shifts ?? []}
        today={todayDate}
        serverTime={items.data?.serverTime}
        onClose={close}
        onStartEdit={() => {
          setError('');
          setEdit(true);
        }}
        onBackFromEdit={() => {
          setError('');
          setEdit(false);
        }}
        onApprove={approveEntry}
        onForceClose={forceCloseEntry}
        onSaveCorrection={saveCorrection}
        onSaveShift={saveShift}
        onCancelShiftStep={cancelShiftStep}
        onValidationError={setError}
        onOpenEmployeeRecords={userId => {
          close();
          setScreen(1);
          setEmployee(userId);
          setDay('');
          setStatus('');
          setPage(1);
        }}
        onEditShiftFromInfo={info => {
          setShiftInfo(null);
          setCancelShift(false);
          setShift({
            date: cairoDate(new Date(info.shift.planned_start)),
            employee: info.employee.id,
            shift: info.shift,
          });
        }}
      />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
