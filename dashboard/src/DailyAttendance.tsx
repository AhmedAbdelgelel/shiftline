import {useEffect,useMemo,useState} from 'react';
import {
  cairoDate,
  duration,
  shortTime,
  statusLabels,
  type Entry,
  type Items,
  type Lang,
  type Member,
  type Plan,
  type Report,
  type Shift,
} from '../../shared/client';
import {Avatar,Button,InlineLoadingPill,PersonCell,StatStrip,StatusBadge,type StatItem} from './components';
import {dict} from './i18n';
import {Icon,type IconName} from './icons';

type FilterMode = 'all' | 'working' | 'break' | 'done' | 'waiting' | 'late' | 'open';

type TeamRow = {
  key: string;
  userId: string;
  name: string;
  location: string;
  shift?: Shift;
  entry?: Entry;
  on: boolean;
  onBreak: boolean;
  waiting: boolean;
  lateOrAbsent: boolean;
  statusLabel: string;
  statusCls: string;
};

function toDayMinutes(iso: string, focusDay: string) {
  const dayStr = cairoDate(new Date(iso));
  if (dayStr < focusDay) return 0;
  if (dayStr > focusDay) return 1440;
  const [h, m] = shortTime(iso).split(':').map(Number);
  return h * 60 + m;
}

function ActivityTimeline({
  row,
  lang,
  isToday,
  nowIso,
  nowMs,
  nowPos,
  span,
  tickStep,
  posPct,
}: {
  row: TeamRow;
  lang: Lang;
  isToday: boolean;
  nowIso: string;
  nowMs: number;
  nowPos: number;
  span: number;
  tickStep: number;
  posPct: (iso: string) => number;
}) {

  const t = dict[lang];
  const {shift:s, entry:e} = row;
  const range = (start:string,end:string|null) => shortTime(start)+' – '+(end ? shortTime(end) : t.daily.now);
  const planned = s ? range(s.planned_start,s.planned_end) : t.common.noShift;
  const actual = e ? range(e.clock_in,e.clock_out) : row.statusLabel;
  const late = s && e ? Math.max(0,Math.round((Date.parse(e.clock_in)-Date.parse(s.planned_start))/60000)) : 0;
  const delay = late ? t.daily.lateBy(late) : row.lateOrAbsent && !e ? t.daily.missedStart : '';
  const pause = e?.breaks.find(b=>!b.end_at);
  const breaks = e?.breaks.map(b=>range(b.start_at,b.end_at)).join(', ');
  const rest = pause ? t.daily.breakActive(Math.max(0,Math.floor((nowMs-Date.parse(pause.start_at))/60000)))
    : e && e.breaks.length ? t.daily.breakSummary(e.breaks.length,Math.round(e.breakSeconds/60)) : '';
  const segment = (start:string, end:string) => ({
    left: posPct(start)+'%', width: Math.max(0,posPct(end)-posPct(start))+'%'
  });
  const missedEnd = s && new Date(Math.min(Date.parse(s.planned_end), Date.parse(e?.clock_in ?? nowIso))).toISOString();
  return (
    <div className="activity-lane">
      <div className="lane-caption">
        <bdi>{e ? actual : t.daily.plannedShort+' '+planned}</bdi>
        {e && s && <span className="planned-range">{t.daily.plannedShort} <bdi>{planned}</bdi></span>}
        {delay && <span className="delay-text">{delay}</span>}
        {rest && <span className="break-text" title={breaks}>{rest}</span>}
      </div>
      <div dir="ltr" className="timeline-plot" role="img"
        aria-label={[t.daily.timelineLabel(planned,actual),delay,rest,breaks].filter(Boolean).join(', ')}
        style={{'--step':100*tickStep/span+'%'} as React.CSSProperties}>
        {s && <i className="plan-track" style={segment(s.planned_start,s.planned_end)} title={t.daily.plannedShort+' '+planned}/>}
        {s && missedEnd && delay && <i className="actual-track bar-missed" style={segment(s.planned_start,missedEnd)} title={delay}/>}
        {e && <i className="actual-track bar-worked" style={segment(e.clock_in,e.clock_out ?? nowIso)} title={actual}/>}
        {e?.breaks.map(b=><i key={b.id} className="actual-track bar-pause"
          style={segment(b.start_at,b.end_at ?? nowIso)}
          title={t.daily.legend.break+' '+range(b.start_at,b.end_at)}/>)}
        {isToday && nowPos>0 && nowPos<100 && <i className="time-cursor" style={{left:nowPos+'%'}}/>}
      </div>
    </div>
  );
}

export function DailyAttendance({
  focusDay,
  today,
  lang,
  refreshing = false,
  report,
  plan,
  items,
  onSelectDay,
  onSelectEntry,
  onSelectShift,
  onOpenReports,
}: {
  focusDay: string;
  today: string;
  lang: Lang;
  refreshing?: boolean;
  report?: Report;
  plan?: Plan;
  items?: Items;
  onSelectDay: (d: string) => void;
  onSelectEntry: (e: Entry) => void;
  onSelectShift: (s: Shift, employee: Member, delayed: boolean) => void;
  onOpenReports: () => void;
}) {
  const [mode, setMode] = useState<FilterMode>('all');
  const [timeline, setTimeline] = useState(true);
  const [search, setSearch] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const t = dict[lang];
  const detailChevron: IconName = lang === 'ar' ? 'ChevronLeft' : 'ChevronRight';

  useEffect(() => {
    if (focusDay !== today) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [focusDay, today]);

  const nowIso = new Date(nowMs).toISOString();

  const employees = plan?.employees ?? [];
  const employeeMap = useMemo(() => new Map(employees.map(u => [u.id, u])), [employees]);

  const dayShifts = useMemo(
    () => (plan?.shifts ?? []).filter(s => !s.cancelled && cairoDate(new Date(s.planned_start)) === focusDay),
    [plan?.shifts, focusDay]
  );

  const shiftsById = useMemo(() => new Map((plan?.shifts ?? []).map(s => [s.id, s])), [plan?.shifts]);
  const shiftsByUser = useMemo(() => new Map(dayShifts.map(s => [s.user_id, s])), [dayShifts]);

  const rows = useMemo<TeamRow[]>(() => {

    const entries = items?.items ?? [];
    const seenUsersWithShift = new Set<string>();
    const list: TeamRow[] = [];

    for (const e of entries) {
      const s = (e.shift_id ? shiftsById.get(e.shift_id) : undefined) ?? shiftsByUser.get(e.user_id);
      if (s) seenUsersWithShift.add(s.id);
      const memberName = employeeMap.get(e.user_id)?.name ?? t.common.employeeFallback;
      const on = !e.clock_out;
      const onBrk = on && e.breaks.some(b => !b.end_at);
      const waiting = !!e.clock_out && e.status !== 'approved';
      list.push({
        key: e.id,
        userId: e.user_id,
        name: memberName,
        location: s?.location ?? t.common.noShift,
        shift: s,
        entry: e,
        on,
        onBreak: onBrk,
        waiting,
        lateOrAbsent: e.late,
        statusLabel: e.clock_out
          ? statusLabels[lang][e.status]
          : onBrk
            ? t.common.onBreak
            : t.common.working,
        statusCls: e.clock_out
          ? e.status === 'approved'
            ? 'pill-approved'
            : e.status === 'corrected'
              ? 'pill-corrected'
              : 'pill-pending'
          : onBrk
            ? 'pill-coffee'
            : 'pill-working',
      });
    }

    for (const s of dayShifts) {
      if (seenUsersWithShift.has(s.id)) continue;
      const member = employeeMap.get(s.user_id);
      const delayed = Date.parse(s.planned_start) < nowMs && focusDay <= today;
      list.push({
        key: 'shift-' + s.id,
        userId: s.user_id,
        name: member?.name ?? t.common.employeeFallback,
        location: s.location,
        shift: s,
        on: false,
        onBreak: false,
        waiting: false,
        lateOrAbsent: delayed,
        statusLabel: delayed ? t.common.absent : t.common.scheduled,
        statusCls: delayed ? 'pill-absent' : 'pill-planned',
      });
    }

    return list;
  }, [items?.items, dayShifts, shiftsById, shiftsByUser, employeeMap, focusDay, today, lang, t, nowMs]);

  const matchesMode = (r: TeamRow, m: FilterMode) => {
    if (m === 'all') return true;
    if (m === 'working') return r.on && !r.onBreak;
    if (m === 'break') return r.onBreak;
    if (m === 'done') return !!r.entry?.clock_out;
    if (m === 'waiting') return r.waiting;
    if (m === 'late') return r.lateOrAbsent;
    if (m === 'open') return r.on;
    return true;
  };

  const countFor = (m: FilterMode) => rows.filter(r => matchesMode(r, m)).length;

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      r =>
        matchesMode(r, mode) &&
        (!q || r.name.toLowerCase().includes(q) || r.location.toLowerCase().includes(q))
    );
  }, [rows, mode, search]);

  const {axisStart, span, tickStep, ticks, nowPos} = useMemo(() => {
    const mins: number[] = [];
    for (const r of rows) {
      if (r.shift) {
        mins.push(toDayMinutes(r.shift.planned_start, focusDay));
        mins.push(toDayMinutes(r.shift.planned_end, focusDay));
      }
      if (r.entry) {
        mins.push(toDayMinutes(r.entry.clock_in, focusDay));
        mins.push(toDayMinutes(r.entry.clock_out ?? nowIso, focusDay));
      }
    }

    const minHour = mins.length ? Math.floor(Math.min(...mins)/60) : 7;
    const maxHour = mins.length ? Math.ceil(Math.max(...mins)/60) : 19;
    const stepHours = maxHour-minHour > 16 ? 4 : maxHour-minHour > 10 ? 3 : 2;
    const desired = Math.min(24,Math.max(6,Math.ceil((maxHour-minHour+1)/stepHours)*stepHours));
    const start = Math.max(0,Math.min(24-desired,Math.floor((minHour+maxHour-desired)/2)));
    const end = start+desired;
    const s = end - start;
    const tList = Array.from({length: Math.floor(s / stepHours) + 1}, (_, i) => ({
      pct: (stepHours * i * 100) / s,
      label: String(start + i * stepHours).padStart(2, '0') + ':00',
    }));
    const nMin = toDayMinutes(nowIso, focusDay);
    const nPct = Math.min(100, Math.max(0, ((nMin / 60 - start) * 100) / s));
    return {axisStart: start, span: s, tickStep: stepHours, ticks: tList, nowPos: nPct};
  }, [rows, focusDay, nowIso]);

  const posPct = (iso: string) => {
    const mins = toDayMinutes(iso, focusDay);
    return Math.min(100, Math.max(0, ((mins / 60 - axisStart) * 100) / span));
  };

  const isToday = focusDay === today;
  const openCount = isToday ? (report?.live.length ?? countFor('open')) : rows.filter(r => !!r.entry).length;
  const activeRows = new Map(rows.flatMap(row => row.on && row.entry ? [[row.entry.id, row.entry] as const] : []));
  const liveOnDuty = report?.live ?? rows.flatMap(row => row.on && row.entry ? [{
    id: row.entry.id, name: row.name, clock_in: row.entry.clock_in, onBreak: row.onBreak,
  }] : []);

  const statItems: StatItem[] = [
    {
      label: isToday ? t.daily.onDutyNow : t.daily.attended,
      value: openCount,
      desc: dayShifts.length && rows.length === dayShifts.length && openCount <= dayShifts.length ? t.daily.ofScheduled(dayShifts.length) : t.daily.ofStaff(employees.length),
      icon: 'UsersRound',
      tone: 'green',
      onClick: () => { setSearch(''); setMode(isToday ? 'open' : 'all'); },
    },
    {
      label: t.daily.weeklyHours,
      value: report ? duration(report.totals.netSeconds) : '—',
      desc: t.daily.netWorked,
      icon: 'Clock3',
      tone: 'blue',
      onClick: onOpenReports,
    },
    {
      label: t.daily.weeklyOvertime,
      value: report ? duration(report.totals.overtimeSeconds) : '—',
      desc: t.daily.abovePlanned,
      icon: 'Timer',
      tone: 'purple',
      onClick: onOpenReports,
    },
    {
      label: t.daily.lateAbsent,
      value: countFor('late'),
      desc: t.daily.afterShiftStart,
      icon: 'AlarmClock',
      tone: 'amber',
      onClick: () => { setSearch(''); setMode('late'); },
    },
  ];

  const tabItems: {id: FilterMode; label: string}[] = [
    {id: 'all', label: t.daily.tabs.all},
    {id: 'working', label: t.daily.tabs.working},
    {id: 'break', label: t.daily.tabs.break},
    {id: 'done', label: t.daily.tabs.done},
    {id: 'waiting', label: t.daily.tabs.waiting},
    {id: 'late', label: t.daily.tabs.late},
    ...(mode === 'open' ? [{id: 'open' as const, label: t.daily.tabs.open}] : []),
  ];

  return (
    <div className="attendance-view grid min-w-0 gap-4">
      <StatStrip items={statItems} />

      {isToday && (
        <section aria-label={t.daily.liveBoardTitle} className="live-board card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  liveOnDuty.length > 0 ? 'bg-[#0f6b52] dark:bg-[#3cc89b]' : 'bg-muted/50'
                }`}
              />
              <h2 className="text-sm font-bold text-ink">{t.daily.liveBoardTitle}</h2>
              <span className="rounded-md bg-control px-2 py-0.5 text-xs font-semibold text-muted">{liveOnDuty.length}</span>
            </div>
            {liveOnDuty.length === 0 && (
              <p className="text-xs text-muted" aria-live="polite">{t.daily.liveBoardEmpty}</p>
            )}
          </div>
          {liveOnDuty.length > 0 && (
            <div className="live-people">
              {liveOnDuty.map(person => {
                const entry = activeRows.get(person.id);
                const breakStart = entry?.breaks.find(b => !b.end_at)?.start_at;
                const since = person.onBreak ? breakStart : person.clock_in;
                const classes = 'live-person';
                const content = <>
                  <Avatar name={person.name} id={entry?.user_id ?? person.id} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold text-ink">{person.name}</span>
                    <span className="flex items-center gap-1.5 text-xs text-muted">
                      <i className={`inline-block h-1.5 w-1.5 rounded-full ${person.onBreak ? 'bg-[#d97706]' : 'bg-[#0f6b52] dark:bg-[#3cc89b]'}`} />
                      <span>{person.onBreak ? t.common.onBreak : t.common.working}</span>
                      {since && <bdi>· {t.daily.since(shortTime(since))}</bdi>}
                    </span>
                  </span>
                </>;
                return entry
                  ? <button key={person.id} type="button" onClick={() => onSelectEntry(entry)} className={classes + ' hover:border-accent/40 hover:bg-hover'}>{content}</button>
                  : <div key={person.id} className={classes}>{content}</div>;
              })}
            </div>
          )}
        </section>
      )}

      <section className="team-card card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-[18px] font-bold tracking-tight text-ink">{t.daily.teamActivity}</h2>
            {isToday && (
              <span className="inline-flex items-center gap-2 text-[12.5px] font-semibold" style={{color:"var(--sl-now-line)"}}>
                <i className="inline-block h-1.5 w-1.5 rounded-full bg-current" />
                <span>{t.daily.now} <bdi>{shortTime(nowIso)}</bdi></span>
              </span>
            )}
            {refreshing && <InlineLoadingPill lang={lang} />}
          </div>

          <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
            <div className="relative min-w-[160px] flex-1 sm:w-56 sm:flex-none">
              <Icon name="ListFilter" className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="search"
                aria-label={t.daily.searchPlaceholder}
                placeholder={t.daily.searchPlaceholder}
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="min-h-[36px] ps-9 text-[13px]"
              />
            </div>

            <div className="flex gap-0.5 rounded-[10px] bg-control p-1" role="group" aria-label={t.daily.viewMode}>
              <button
                type="button"
                aria-pressed={timeline}
                onClick={() => setTimeline(true)}
                className={`min-h-[30px] rounded-[7px] px-3 py-1 text-[13px] font-semibold transition-all ${
                  timeline ? 'bg-card text-ink shadow-xs' : 'text-muted hover:text-ink'
                }`}
              >
                {t.daily.timeline}
              </button>
              <button
                type="button"
                aria-pressed={!timeline}
                onClick={() => setTimeline(false)}
                className={`min-h-[30px] rounded-[7px] px-3 py-1 text-[13px] font-semibold transition-all ${
                  !timeline ? 'bg-card text-ink shadow-xs' : 'text-muted hover:text-ink'
                }`}
              >
                {t.daily.list}
              </button>
            </div>
          </div>
        </div>

        <div className="status-tabs flex gap-5 overflow-x-auto border-b border-line px-5" role="tablist" aria-label={t.daily.filterByStatus}>
          {tabItems.map(tab => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(tab.id)}
                className={`flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 px-0.5 text-[13.5px] font-semibold transition-colors ${
                  active ? 'border-accent-ink text-ink' : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`rounded-md px-1.5 py-0.5 text-xs ${active ? 'bg-pale text-pale-ink' : 'bg-control text-muted'}`}>
                  {countFor(tab.id)}
                </span>
              </button>
            );
          })}
        </div>

        {!rows.length ? (
          <div className="grid justify-items-center gap-2.5 px-5 py-12 text-center text-muted">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-subtle text-muted">
              <Icon name="CalendarDays" className="h-5 w-5" />
            </span>
            <h3 className="text-base font-semibold text-ink">{t.daily.noDayData}</h3>
            <Button variant="link" onclick={() => onSelectDay(today)}>
              <Icon name="CalendarDays" className="h-4 w-4" />
              {t.daily.backToToday}
            </Button>
          </div>
        ) : !filteredRows.length ? (
          <div className="grid justify-items-center gap-2.5 px-5 py-12 text-center text-muted">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-subtle text-muted">
              <Icon name="ListFilter" className="h-5 w-5" />
            </span>
            <h3 className="text-base font-semibold text-ink">{t.daily.noMatches}</h3>
            <Button
              variant="link"
              onclick={() => {
                setSearch('');
                setMode('all');
              }}
            >
              <Icon name="RotateCcw" className="h-4 w-4" />
              {t.daily.clearFilters}
            </Button>
          </div>
        ) : (
          <>
            <div className="table-scroll hidden overflow-x-auto md:block" tabIndex={0} role="region" aria-label={t.daily.teamActivity}>
              <table className={timeline ? "team-table w-full border-collapse" : "w-full border-collapse"}>
                <thead>
                  <tr>
                    <th className="w-[164px] lg:w-[198px]">{t.daily.columns.employee}</th>
                    <th className="w-[108px] lg:w-[126px]">{t.daily.columns.status}</th>
                    {timeline ? (
                      <th className="min-w-[244px]">
                        <div className="hour-scale relative h-5" dir="ltr">
                          {ticks.map((tk, idx) => (
                            <span
                              key={tk.label}
                              className={`absolute bottom-0 text-[11px] font-medium text-muted tabular-nums ${
                                idx === 0 || idx === ticks.length - 1 ? '' : '-translate-x-1/2'
                              }`}
                              style={idx === ticks.length - 1 ? {right: '0%'} : {left: `${tk.pct}%`}}
                            >
                              {tk.label}
                            </span>
                          ))}
                        </div>
                      </th>
                    ) : (
                      <>
                        <th>{t.daily.columns.shift}</th>
                        <th>{t.daily.columns.clockIn}</th>
                        <th>{t.daily.columns.clockOut}</th>
                        <th>{t.daily.columns.break}</th>
                      </>
                    )}
                    <th className="w-[70px] text-center lg:w-[82px]">{t.daily.columns.net}</th>
                    <th className="w-[82px] text-center lg:w-[94px]">{t.daily.columns.action}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map(r => {
                    const s = r.shift;
                    const e = r.entry;

                    const handleAction = () => {
                      if (e) {
                        onSelectEntry(e);
                      } else if (s) {
                        onSelectShift(s, {id: r.userId, name: r.name}, r.lateOrAbsent);
                      }
                    };

                    return (
                      <tr key={r.key} className="transition-colors hover:bg-hover/65">
                        <td className="max-w-[164px] lg:max-w-[198px]">
                          <PersonCell name={r.name} id={r.userId} sub={r.location} size="sm" />
                        </td>
                        <td>
                          {e ? (
                            <StatusBadge entry={e} lang={lang} />
                          ) : (
                            <span className={`pill ${r.statusCls}`}>
                              <i className="dot" />
                              {r.statusLabel}
                            </span>
                          )}
                        </td>
                        {timeline ? (
                          <td>
                            <ActivityTimeline
                              row={r}
                              lang={lang}
                              isToday={isToday}
                              nowIso={nowIso}
                              nowMs={nowMs}
                              nowPos={nowPos}
                              span={span}
                              tickStep={tickStep}
                              posPct={posPct}
                            />
                          </td>
                        ) : (
                          <>
                            <td>
                              <bdi>{s ? `${shortTime(s.planned_start)} – ${shortTime(s.planned_end)}` : '—'}</bdi>
                            </td>
                            <td>
                              <bdi>{e ? shortTime(e.clock_in) : '—'}</bdi>
                            </td>
                            <td>
                              <bdi>{e ? shortTime(e.clock_out) : '—'}</bdi>
                            </td>
                            <td>
                              <bdi>{e ? duration(e.breakSeconds) : '—'}</bdi>
                            </td>
                          </>
                        )}
                        <td className="text-center font-semibold tabular-nums">
                          <bdi>{e ? duration(e.netSeconds, e.netSeconds < 60 && e.netSeconds > 0) : '—'}</bdi>
                        </td>
                        <td className="text-center">
                          <Button variant="link" onclick={handleAction} className="whitespace-nowrap">
                            <span>{t.common.details}</span>
                            <Icon name={detailChevron} className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-line md:hidden">
              {filteredRows.map(r => {
                const s = r.shift;
                const e = r.entry;
                const handleAction = () => {
                  if (e) {
                    onSelectEntry(e);
                  } else if (s) {
                    onSelectShift(s, {id: r.userId, name: r.name}, r.lateOrAbsent);
                  }
                };
                return (
                  <div key={r.key} className="compact-activity grid gap-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <PersonCell name={r.name} id={r.userId} sub={r.location} size="sm" />
                      {e ? (
                        <StatusBadge entry={e} lang={lang} />
                      ) : (
                        <span className={`pill shrink-0 ${r.statusCls}`}>
                          <i className="dot" />
                          {r.statusLabel}
                        </span>
                      )}
                    </div>

                    {timeline ? (
                      <>
                      <div className="flex justify-between text-[11px] text-muted" dir="ltr">{ticks.map(tick=><bdi key={tick.label}>{tick.label}</bdi>)}</div>
                      <ActivityTimeline
                        row={r}
                        lang={lang}
                        isToday={isToday}
                        nowIso={nowIso}
                        nowMs={nowMs}
                        nowPos={nowPos}
                        span={span}
                        tickStep={tickStep}
                        posPct={posPct}
                      />
                      </>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5 rounded-[10px] border border-line bg-subtle/45 p-3 text-xs">
                        <div>
                          <span className="block text-[11px] text-muted">{t.daily.columns.shift}</span>
                          <b className="font-semibold text-ink tabular-nums">
                            <bdi>{s ? `${shortTime(s.planned_start)} – ${shortTime(s.planned_end)}` : '—'}</bdi>
                          </b>
                        </div>
                        <div>
                          <span className="block text-[11px] text-muted">{t.daily.columns.break}</span>
                          <b className="font-semibold text-ink tabular-nums">
                            <bdi>{e ? duration(e.breakSeconds) : '—'}</bdi>
                          </b>
                        </div>
                        <div>
                          <span className="block text-[11px] text-muted">{t.daily.columns.clockIn}</span>
                          <b className="font-semibold text-ink tabular-nums">
                            <bdi>{e ? shortTime(e.clock_in) : '—'}</bdi>
                          </b>
                        </div>
                        <div>
                          <span className="block text-[11px] text-muted">{t.daily.columns.clockOut}</span>
                          <b className="font-semibold text-ink tabular-nums">
                            <bdi>{e ? shortTime(e.clock_out) : '—'}</bdi>
                          </b>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-muted">
                        {t.daily.columns.net}:{' '}
                        <strong className="font-semibold text-ink tabular-nums">
                          <bdi>{e ? duration(e.netSeconds, e.netSeconds < 60 && e.netSeconds > 0) : '—'}</bdi>
                        </strong>
                      </span>
                      <Button variant="link" onclick={handleAction}>
                        <span>{t.common.details}</span>
                        <Icon name={detailChevron} className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {timeline && filteredRows.length > 0 && (
          <footer className="timeline-key">
            <span className="inline-flex items-center gap-1.5">
              <i className="bar-worked inline-block h-2.5 w-3.5 rounded-[3px]" />
              {t.daily.legend.worked}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="bar-pause inline-block h-2.5 w-3.5 rounded-[3px]" />
              {t.daily.legend.break}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="plan-swatch" />
              {t.daily.legend.scheduled}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="bar-missed inline-block h-2.5 w-3.5 rounded-[3px]" />
              {t.daily.legend.late}
            </span>
          </footer>
        )}
      </section>
    </div>
  );
}
