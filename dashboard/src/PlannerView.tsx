import {cairoDate,humanDay,move,shortTime,type Lang,type Plan,type Shift} from '../../shared/client';
import {Button,InlineLoadingPill,PersonCell} from './components';
import {dict} from './i18n';
import {Icon,type IconName} from './icons';

function formatShiftDuration(startIso: string, endIso: string): string {
  const sec = Math.max(0, (Date.parse(endIso) - Date.parse(startIso)) / 1000);
  if (sec < 3600) return `${Math.max(1, Math.round(sec / 60))}m`;
  const hrs = Math.round((sec / 3600) * 10) / 10;
  return `${hrs}h`;
}

function formatTotalHours(seconds: number): string {
  if (seconds <= 0) return '0h';
  const hrs = Math.round((seconds / 3600) * 10) / 10;
  return `${hrs}h`;
}

export function PlannerView({
  plan,
  lang,
  refreshing = false,
  week,
  today,
  employee,
  onEmployee,
  onWeek,
  onEditShift,
}: {
  plan: Plan;
  lang: Lang;
  refreshing?: boolean;
  week: string;
  today: string;
  employee: string;
  onEmployee: (v: string) => void;
  onWeek: (w: string) => void;
  onEditShift: (arg: {date: string; employee: string; shift?: Shift}) => void;
}) {
  const t = dict[lang];
  const days = Array.from({length: 7}, (_, i) => move(plan.from, i));
  const members = plan.employees.filter(u => !employee || u.id === employee);
  const memberNames = new Map(plan.employees.map(u => [u.id, u.name]));
  const prevIcon: IconName = lang === 'ar' ? 'ChevronRight' : 'ChevronLeft';
  const nextIcon: IconName = lang === 'ar' ? 'ChevronLeft' : 'ChevronRight';

  const weeklyStatsByUser = new Map<string, {seconds: number; count: number}>();
  const coverageByDay = new Map<string, number>();

  for (const s of plan.shifts) {
    if (s.cancelled) continue;
    const dayKey = cairoDate(new Date(s.planned_start));
    if (days.includes(dayKey) && (!employee || s.user_id === employee)) {
      coverageByDay.set(dayKey, (coverageByDay.get(dayKey) ?? 0) + 1);
    }
    const durSec = Math.max(0, (Date.parse(s.planned_end) - Date.parse(s.planned_start)) / 1000);
    const prev = weeklyStatsByUser.get(s.user_id) ?? {seconds: 0, count: 0};
    prev.seconds += durSec;
    prev.count += 1;
    weeklyStatsByUser.set(s.user_id, prev);
  }

  return (
    <div className="grid gap-5">
      <div className="card flex flex-wrap items-end justify-between gap-3 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-[165px] flex-1 sm:flex-none">
            {t.planner.employee}
            <select aria-label={t.planner.employee} value={employee} onChange={e => onEmployee(e.target.value)}>
              <option value="">{t.planner.allStaff}</option>
              {plan.employees.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <div className="flex min-h-10 items-center gap-1 rounded-[10px] border border-line bg-subtle/50 px-1.5">
            <button
              type="button"
              aria-label={t.planner.previousWeek}
              title={t.planner.previousWeek}
              onClick={() => onWeek(move(week, -7))}
              className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-hover hover:text-ink"
            >
              <Icon name={prevIcon} className="h-[17px] w-[17px]" />
            </button>
            <b className="px-1.5 text-xs font-semibold text-ink tabular-nums sm:text-sm">
              {humanDay(days[0], lang)} – {humanDay(days[6], lang)}
            </b>
            <button
              type="button"
              aria-label={t.planner.nextWeek}
              title={t.planner.nextWeek}
              onClick={() => onWeek(move(week, 7))}
              className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-hover hover:text-ink"
            >
              <Icon name={nextIcon} className="h-[17px] w-[17px]" />
            </button>
          </div>

          {refreshing && <InlineLoadingPill lang={lang} />}
        </div>

        <div className="flex gap-2">
          <Button onclick={() => onWeek(today)} className="min-h-10">
            {t.planner.thisWeek}
          </Button>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="table-scroll hidden overflow-x-auto md:block" tabIndex={0} role="region" aria-label={t.screens[2]}>
          <table className="week-table w-full min-w-[820px] border-collapse text-center">
            <thead>
              <tr>
                <th className="sticky start-0 z-10 w-52 border-e border-line bg-subtle text-start">
                  {t.planner.employee}
                </th>
                {days.map(d => {
                  const isToday = d === today;
                  const dayCount = coverageByDay.get(d) ?? 0;
                  return (
                    <th
                      key={d}
                      className={`min-w-[106px] text-center ${
                        isToday ? 'border-t-2 border-t-accent bg-pale/65 text-accent-ink' : ''
                      }`}
                    >
                      <div className="grid justify-items-center gap-1">
                        <span>{humanDay(d, lang)}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal tabular-nums ${
                            dayCount > 0
                              ? isToday
                                ? 'bg-accent text-white'
                                : 'border border-line bg-card text-muted'
                              : 'text-muted/65'
                          }`}
                        >
                          <bdi>{t.planner.dayCoverage(dayCount)}</bdi>
                        </span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {members.map(u => {
                const stats = weeklyStatsByUser.get(u.id);
                const sub =
                  stats && stats.count > 0
                    ? t.planner.scheduledSummary(formatTotalHours(stats.seconds), stats.count)
                    : t.planner.unscheduled;
                return (
                  <tr key={u.id} className="transition-colors hover:bg-hover/40">
                    <td className="sticky start-0 z-10 border-e border-line bg-card text-start">
                      <PersonCell name={u.name} id={u.id} sub={sub} size="sm" />
                    </td>
                    {days.map(date => {
                      const slots = plan.shifts.filter(
                        s => !s.cancelled && s.user_id === u.id && cairoDate(new Date(s.planned_start)) === date
                      );
                      const isToday = date === today;
                      return (
                        <td key={date} className={`p-2 align-top ${isToday ? 'bg-pale/30' : ''}`}>
                          <div className="grid gap-1.5">
                            {slots.map(s => (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => onEditShift({date, employee: u.id, shift: s})}
                                className={`grid min-h-[60px] w-full justify-items-center gap-1 rounded-[10px] border border-line border-s-[3px] border-s-accent px-2 py-2 text-center transition-all ${
                                  isToday
                                    ? 'bg-pale text-pale-ink hover:bg-pale/80'
                                    : 'bg-subtle/75 text-ink hover:border-accent/40 hover:bg-hover'
                                }`}
                              >
                                <bdi className="text-[12.5px] font-semibold leading-tight tabular-nums">
                                  {shortTime(s.planned_start)} – {shortTime(s.planned_end)}
                                </bdi>
                                <div className="flex max-w-full items-center justify-center gap-1 text-[11px] font-normal text-muted">
                                  <Icon name="MapPin" className="h-3 w-3 shrink-0" />
                                  <span className="max-w-[78px] truncate">{s.location}</span>
                                  <span className="rounded bg-card/85 px-1 text-[10px] font-semibold tabular-nums">
                                    <bdi>{formatShiftDuration(s.planned_start, s.planned_end)}</bdi>
                                  </span>
                                </div>
                              </button>
                            ))}
                            {!slots.length && (
                              <button
                                type="button"
                                aria-label={`${u.name} ${date}`}
                                onClick={() => onEditShift({date, employee: u.id})}
                                className="grid min-h-[60px] w-full place-items-center rounded-[10px] border border-dashed border-transparent text-muted/60 transition-colors hover:border-accent-ink/70 hover:bg-pale/35 hover:text-accent-ink"
                              >
                                <Icon name="Plus" className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="divide-y divide-line md:hidden">
          {days.map(date => {
            const isToday = date === today;
            const dayShifts = plan.shifts.filter(
              s =>
                !s.cancelled &&
                cairoDate(new Date(s.planned_start)) === date &&
                (!employee || s.user_id === employee)
            );
            const targetEmployee = employee || members[0]?.id || '';
            return (
              <div key={date} className={`grid gap-2.5 p-4 ${isToday ? 'bg-pale/25' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <strong className={`text-sm font-bold ${isToday ? 'text-accent-ink' : 'text-ink'}`}>
                      {humanDay(date, lang)}
                    </strong>
                    <span className="rounded-full border border-line bg-subtle px-2 py-0.5 text-[11px] font-semibold text-muted tabular-nums">
                      <bdi>{t.planner.dayCoverage(dayShifts.length)}</bdi>
                    </span>
                  </div>
                  {targetEmployee && (
                    <button
                      type="button"
                      onClick={() => onEditShift({date, employee: targetEmployee})}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-accent-ink hover:bg-pale"
                    >
                      <Icon name="Plus" className="h-3.5 w-3.5" />
                      <span>{t.planner.addShift}</span>
                    </button>
                  )}
                </div>

                {dayShifts.length ? (
                  <div className="grid gap-2">
                    {dayShifts.map(s => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => onEditShift({date, employee: s.user_id, shift: s})}
                        className="flex w-full items-center justify-between gap-2 rounded-[10px] border border-line border-s-[3px] border-s-accent bg-subtle/60 px-3 py-2.5 text-start transition-colors hover:bg-hover"
                      >
                        <PersonCell
                          name={memberNames.get(s.user_id) ?? ''}
                          id={s.user_id}
                          sub={s.location}
                          size="sm"
                        />
                        <div className="text-end tabular-nums">
                          <bdi className="block text-xs font-semibold text-ink">
                            {shortTime(s.planned_start)} – {shortTime(s.planned_end)}
                          </bdi>
                          <small className="text-[11px] text-muted">
                            <bdi>{formatShiftDuration(s.planned_start, s.planned_end)}</bdi>
                          </small>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted">{t.planner.noShiftsDay}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
