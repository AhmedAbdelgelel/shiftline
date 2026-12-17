import {useMemo,useState} from 'react';
import {duration,humanDay,timezone,type Lang,type Member,type Report} from '../../shared/client';
import {InlineLoadingPill,PersonCell,StatStrip,type StatItem} from './components';
import {dict} from './i18n';
import {Icon} from './icons';

function formatHoursShort(seconds: number): string {
  if (seconds <= 0) {
    return '0m';
  }
  if (seconds < 3600) {
    return `${Math.max(1, Math.round(seconds / 60))}m`;
  }
  const rounded = Math.round((seconds / 3600) * 10) / 10;
  return `${rounded}h`;
}

function shortDateParts(dateText: string, lang: Lang): {weekday: string; monthDay: string} {
  const anchor = new Date(`${dateText}T12:00:00Z`);
  const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
  const weekday = new Intl.DateTimeFormat(locale, {
    timeZone: timezone,
    weekday: 'short',
  }).format(anchor);
  const monthDay = new Intl.DateTimeFormat(locale, {
    timeZone: timezone,
    day: 'numeric',
    month: 'short',
  }).format(anchor);
  return {weekday, monthDay};
}

export function ReportsView({
  report,
  lang,
  refreshing = false,
  employees,
  employee,
  day,
  period,
  onEmployee,
  onDay,
  onPeriod,
}: {
  report: Report;
  lang: Lang;
  refreshing?: boolean;
  employees: Member[];
  employee: string;
  day: string;
  period: string;
  onEmployee: (v: string) => void;
  onDay: (v: string) => void;
  onPeriod: (v: string) => void;
}) {
  const t = dict[lang];
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const statItems: StatItem[] = [
    {
      label: t.reports.stats.dailyRecords,
      value: report.rows.length,
      desc: t.reports.stats.inPeriod,
      icon: 'ListChecks',
      tone: 'blue',
    },
    {
      label: t.reports.stats.periodHours,
      value: duration(report.totals.netSeconds),
      desc: t.reports.stats.totalNet,
      icon: 'Clock3',
      tone: 'green',
    },
    {
      label: t.reports.stats.overtime,
      value: duration(report.totals.overtimeSeconds),
      desc: t.reports.stats.abovePlanned,
      icon: 'Timer',
      tone: 'purple',
    },
    {
      label: t.reports.stats.lateArrivals,
      value: report.totals.late,
      desc: t.reports.stats.lateOccurrences,
      icon: 'AlarmClock',
      tone: 'amber',
    },
  ];

  const {dailyBars, yTicks, teamStats, onTimeRate, onTimeRows, dailyAvgSeconds} = useMemo(() => {
    const byDate = new Map<
      string,
      {net: number; over: number; late: number; entries: Report['rows']}
    >();
    const byMember = new Map<
      string,
      {id: string; name: string; net: number; over: number; late: number; days: number}
    >();
    let cleanRows = 0;

    for (const row of report.rows) {
      if (row.late === 0) {
        cleanRows += 1;
      }

      const dayGroup = byDate.get(row.date) ?? {net: 0, over: 0, late: 0, entries: []};
      dayGroup.net += row.netSeconds;
      dayGroup.over += row.overtimeSeconds;
      dayGroup.late += row.late;
      dayGroup.entries.push(row);
      byDate.set(row.date, dayGroup);

      const memberGroup = byMember.get(row.user_id) ?? {
        id: row.user_id,
        name: row.name,
        net: 0,
        over: 0,
        late: 0,
        days: 0,
      };
      memberGroup.net += row.netSeconds;
      memberGroup.over += row.overtimeSeconds;
      memberGroup.late += row.late;
      memberGroup.days += 1;
      byMember.set(row.user_id, memberGroup);
    }

    const sortedDays = [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-14);
    const rawMaxHours = Math.max(1, ...sortedDays.map(([, v]) => v.net / 3600));
    const steps = [1, 2, 3, 4, 5, 8, 10, 15, 20, 25, 50, 100];
    const step = steps.find(s => s * 4 >= rawMaxHours) ?? Math.ceil(rawMaxHours / 4);
    const maxHours = step * 4;
    const ticks = [maxHours, step * 3, step * 2, step, 0];
    const maxSec = maxHours * 3600;

    const bars = sortedDays.map(([date, val]) => {
      const regular = Math.max(0, val.net - val.over);
      const totalPct = val.net > 0 ? Math.max(4, Math.min(100, (val.net / maxSec) * 100)) : 0;
      const overPct = val.net > 0 && val.over > 0 ? Math.max(4, Math.round((val.over / val.net) * 100)) : 0;
      const regPct = Math.max(0, 100 - overPct);
      return {
        date,
        net: val.net,
        over: val.over,
        regular,
        late: val.late,
        totalPct,
        overPct,
        regPct,
        entries: [...val.entries].sort((a, b) => b.netSeconds - a.netSeconds),
      };
    });

    const totalNet = Math.max(1, report.totals.netSeconds);
    const membersSorted = [...byMember.values()].sort((a, b) => b.net - a.net);
    const maxMemberNet = Math.max(1, ...membersSorted.map(m => m.net));
    const team = membersSorted.map(member => {
      const regular = Math.max(0, member.net - member.over);
      const barWidthPct = member.net > 0 ? Math.max(6, Math.round((member.net / maxMemberNet) * 100)) : 0;
      const regRatio = member.net > 0 ? Math.round((regular / member.net) * 100) : 100;
      const overRatio = Math.max(0, 100 - regRatio);
      return {
        ...member,
        regular,
        sharePct: report.totals.netSeconds > 0 ? Math.round((member.net / totalNet) * 100) : 0,
        barWidthPct,
        regRatio,
        overRatio,
      };
    });

    const rate = report.rows.length > 0 ? Math.round((cleanRows / report.rows.length) * 100) : 100;
    const avgSec = sortedDays.length > 0 ? Math.round(report.totals.netSeconds / sortedDays.length) : 0;

    return {
      dailyBars: bars,
      yTicks: ticks,
      teamStats: team,
      onTimeRate: rate,
      onTimeRows: cleanRows,
      dailyAvgSeconds: avgSec,
    };
  }, [report.rows, report.totals.netSeconds]);

  const activeBar = dailyBars.find(b => b.date === selectedDate) ?? dailyBars[dailyBars.length - 1] ?? null;

  return (
    <div className="grid gap-5">
      <div className="card flex flex-wrap items-end gap-3 p-3.5 sm:p-4">
        <label className="min-w-[165px] flex-1 sm:flex-none">
          {t.reports.employee}
          <select aria-label={t.reports.employee} value={employee} onChange={e => onEmployee(e.target.value)}>
            <option value="">{t.reports.allStaff}</option>
            {employees.map(p => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>

        <label className="min-w-[165px] flex-1 sm:flex-none">
          {t.reports.date}
          <input type="date" value={day} onChange={e => e.target.value && onDay(e.target.value)} />
        </label>

        <label className="min-w-[150px] flex-1 sm:flex-none">
          {t.reports.period}
          <select aria-label={t.reports.period} value={period} onChange={e => onPeriod(e.target.value)}>
            <option value="day">{t.reports.periods.day}</option>
            <option value="week">{t.reports.periods.week}</option>
            <option value="month">{t.reports.periods.month}</option>
          </select>
        </label>

        {refreshing && (
          <div className="ms-auto self-center">
            <InlineLoadingPill lang={lang} />
          </div>
        )}
      </div>

      <StatStrip items={statItems} />

      {dailyBars.length > 0 && (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(310px,1fr)]">
          <section className="card flex min-w-0 flex-col justify-between p-5">
            <div>
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-ink">{t.reports.chartTitle}</h2>
                  <small className="text-xs text-muted">{t.reports.chartSub}</small>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <i
                      className="inline-block h-2.5 w-2.5 rounded-[3px]"
                      style={{backgroundColor: 'var(--sl-bar-worked)'}}
                    />
                    {t.reports.regularWork}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <i
                      className="inline-block h-2.5 w-2.5 rounded-[3px]"
                      style={{backgroundColor: 'var(--sl-bar-overtime)'}}
                    />
                    {t.reports.overtimeLabel}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <i
                      className="inline-block h-2 w-2 rounded-full"
                      style={{backgroundColor: 'var(--sl-bar-pause)'}}
                    />
                    {t.reports.lateMarker}
                  </span>
                </div>
              </div>

              <div dir="ltr" className="flex items-stretch gap-2">
                <div className="flex w-9 shrink-0 flex-col justify-between pt-6 pb-[42px] text-right text-[11px] font-medium text-muted tabular-nums">
                  {yTicks.map(tick => (
                    <span key={tick} className="leading-none">
                      {tick}h
                    </span>
                  ))}
                </div>

                <div className="relative min-w-0 flex-1 overflow-x-auto no-scrollbar">
                  <div className="relative flex min-w-full items-stretch justify-around gap-1.5 px-1">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-1 top-6 bottom-[42px] border-b border-line"
                    >
                      <div className="absolute inset-x-0 top-0 border-t border-dashed border-line/70" />
                      <div className="absolute inset-x-0 top-[25%] border-t border-dashed border-line/70" />
                      <div className="absolute inset-x-0 top-[50%] border-t border-dashed border-line/70" />
                      <div className="absolute inset-x-0 top-[75%] border-t border-dashed border-line/70" />
                    </div>

                    {dailyBars.map(bar => {
                      const isSelected = activeBar?.date === bar.date;
                      const parts = shortDateParts(bar.date, lang);
                      return (
                        <button
                          key={bar.date}
                          type="button"
                          aria-pressed={isSelected}
                          aria-label={`${humanDay(bar.date, lang)} — ${t.reports.netWork} ${duration(bar.net)}`}
                          onClick={() => setSelectedDate(bar.date)}
                          className={`group relative z-10 flex min-w-[52px] flex-1 cursor-pointer flex-col items-center rounded-[10px] px-1 pt-1 pb-1.5 transition-colors ${
                            isSelected
                              ? 'bg-subtle/85 ring-1 ring-accent/40'
                              : 'hover:bg-subtle/50'
                          }`}
                        >
                          <span className="mb-1 text-[11px] font-semibold text-ink tabular-nums">
                            {formatHoursShort(bar.net)}
                          </span>

                          <div className="flex h-[136px] w-full items-end justify-center">
                            <div
                              className="flex w-7 max-w-9 flex-col justify-end overflow-hidden rounded-t-[6px] transition-opacity group-hover:opacity-90 sm:w-8"
                              style={{height: `${Math.max(4, bar.totalPct)}%`}}
                            >
                              {bar.overPct > 0 && (
                                <div
                                  className="w-full shrink-0"
                                  style={{
                                    height: `${bar.overPct}%`,
                                    backgroundColor: 'var(--sl-bar-overtime)',
                                  }}
                                />
                              )}
                              <div
                                className="w-full flex-1"
                                style={{backgroundColor: 'var(--sl-bar-worked)'}}
                              />
                            </div>
                          </div>

                          <div className="mt-2 flex flex-col items-center leading-tight">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink">
                              <span>{parts.weekday}</span>
                              {bar.late > 0 && (
                                <i
                                  className="inline-block h-1.5 w-1.5 rounded-full"
                                  style={{backgroundColor: 'var(--sl-bar-pause)'}}
                                />
                              )}
                            </span>
                            <span className="text-[10px] text-muted">{parts.monthDay}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {activeBar && (
              <div className="mt-4 rounded-[12px] border border-line bg-subtle/55 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-sm font-bold text-ink">
                      {humanDay(activeBar.date, lang)}
                    </strong>
                    <span className="rounded-full border border-line bg-card px-2 py-0.5 text-[11px] font-semibold text-muted">
                      <bdi>{t.reports.staffLogged(activeBar.entries.length)}</bdi>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs font-medium tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-ink">
                      <i
                        className="inline-block h-2 w-2 rounded-full"
                        style={{backgroundColor: 'var(--sl-bar-worked)'}}
                      />
                      {t.reports.regularWork}:{' '}
                      <bdi className="font-semibold">{duration(activeBar.regular)}</bdi>
                    </span>
                    {activeBar.over > 0 && (
                      <span className="inline-flex items-center gap-1.5 text-ink">
                        <i
                          className="inline-block h-2 w-2 rounded-full"
                          style={{backgroundColor: 'var(--sl-bar-overtime)'}}
                        />
                        {t.reports.overtimeLabel}:{' '}
                        <bdi className="font-semibold">+{duration(activeBar.over)}</bdi>
                      </span>
                    )}
                    {activeBar.late > 0 && (
                      <span className="pill pill-pending">
                        <bdi>{t.reports.lateCount(activeBar.late)}</bdi>
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {activeBar.entries.map(entry => (
                    <div
                      key={entry.user_id}
                      className="inline-flex items-center gap-2 rounded-[9px] border border-line bg-card px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-semibold text-ink">{entry.name}</span>
                      <span className="font-semibold text-accent-ink tabular-nums">
                        <bdi>{duration(entry.netSeconds)}</bdi>
                      </span>
                      {entry.overtimeSeconds > 0 && (
                        <span className="rounded bg-subtle px-1.5 py-0.5 text-[10px] font-semibold text-ink tabular-nums">
                          <bdi>+{duration(entry.overtimeSeconds)}</bdi>
                        </span>
                      )}
                      {entry.late > 0 && (
                        <span
                          title={t.reports.lateMarker}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: 'var(--sl-warn-bg)',
                            color: 'var(--sl-warn-text)',
                          }}
                        >
                          <i
                            className="inline-block h-1.5 w-1.5 rounded-full"
                            style={{backgroundColor: 'var(--sl-bar-pause)'}}
                          />
                          {t.reports.lateMarker}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="card flex min-w-0 flex-col gap-4 p-5">
            <div>
              <h2 className="text-base font-bold text-ink">{t.reports.teamTitle}</h2>
              <small className="text-xs text-muted">{t.reports.teamSub}</small>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-[12px] border border-line bg-subtle/55 p-3">
                <div className="text-[11px] font-semibold text-muted">{t.reports.onTimeRate}</div>
                <div className="mt-1 text-xl font-bold text-ink tabular-nums">
                  <bdi>{onTimeRate}%</bdi>
                </div>
                <div className="mt-0.5 text-[11px] text-muted">
                  <bdi>{t.reports.shiftsOnTime(onTimeRows, report.rows.length)}</bdi>
                </div>
              </div>

              <div className="rounded-[12px] border border-line bg-subtle/55 p-3">
                <div className="text-[11px] font-semibold text-muted">{t.reports.dailyAvg}</div>
                <div className="mt-1 text-xl font-bold text-ink tabular-nums">
                  <bdi>{duration(dailyAvgSeconds)}</bdi>
                </div>
                <div className="mt-0.5 text-[11px] text-muted">
                  <bdi>{t.reports.activeDays(dailyBars.length)}</bdi>
                </div>
              </div>
            </div>

            <div className="grid gap-3">
              {teamStats.map(member => (
                <div key={member.id} className="grid gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-semibold text-ink">{member.name}</span>
                      <span className="shrink-0 rounded bg-subtle px-1.5 py-0.5 text-[10px] font-medium text-muted tabular-nums">
                        <bdi>{t.reports.daysCount(member.days)}</bdi>
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 tabular-nums">
                      <span className="font-semibold text-ink">
                        <bdi>{duration(member.net)}</bdi>
                      </span>
                      <span className="text-[11px] text-muted">
                        <bdi>{member.sharePct}%</bdi>
                      </span>
                    </div>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
                    <div
                      className="flex h-full overflow-hidden rounded-full"
                      style={{width: `${member.barWidthPct}%`}}
                    >
                      <div
                        className="h-full"
                        style={{
                          width: `${member.regRatio}%`,
                          backgroundColor: 'var(--sl-bar-worked)',
                        }}
                      />
                      {member.overRatio > 0 && (
                        <div
                          className="h-full"
                          style={{
                            width: `${member.overRatio}%`,
                            backgroundColor: 'var(--sl-bar-overtime)',
                          }}
                        />
                      )}
                    </div>
                  </div>

                  {(member.over > 0 || member.late > 0) && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                      {member.over > 0 && (
                        <span>
                          {t.reports.overtimeLabel}: <bdi>+{duration(member.over)}</bdi>
                        </span>
                      )}
                      {member.late > 0 && (
                        <span style={{color: 'var(--sl-warn-text)'}}>
                          <bdi>{t.reports.lateCount(member.late)}</bdi>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-base font-bold text-ink">
            {t.reports.rangeTitle(humanDay(report.from, lang), humanDay(report.to, lang))}
          </h2>
          <small className="text-xs text-muted">{t.reports.rangeSub}</small>
        </div>

        {report.rows.length ? (
          <div className="table-scroll overflow-x-auto" tabIndex={0} role="region" aria-label={t.screens[3]}>
            <table className="w-full min-w-[600px]">
              <thead>
                <tr>
                  <th>{t.reports.columns.employee}</th>
                  <th>{t.reports.columns.date}</th>
                  <th>{t.reports.columns.net}</th>
                  <th>{t.reports.columns.overtime}</th>
                  <th>{t.reports.columns.late}</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map(e => (
                  <tr key={e.date + e.user_id} className="transition-colors hover:bg-hover/65">
                    <td>
                      <PersonCell name={e.name} id={e.user_id} size="sm" />
                    </td>
                    <td>{humanDay(e.date, lang)}</td>
                    <td className="font-semibold">
                      <bdi>{duration(e.netSeconds)}</bdi>
                    </td>
                    <td>
                      {e.overtimeSeconds > 0 ? (
                        <span className="pill border border-line bg-subtle text-ink">
                          <bdi>+{duration(e.overtimeSeconds)}</bdi>
                        </span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td>
                      {e.late > 0 ? (
                        <span className="pill pill-pending">
                          <bdi>{e.late}</bdi>
                        </span>
                      ) : (
                        <span className="text-muted">0</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid justify-items-center gap-2 p-10 text-center">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-subtle text-muted">
              <Icon name="ChartNoAxesCombined" className="h-5 w-5" />
            </span>
            <p className="font-semibold text-ink">{t.reports.empty}</p>
            <p className="text-xs text-muted">{t.reports.emptyHint}</p>
          </div>
        )}
      </div>
    </div>
  );
}
