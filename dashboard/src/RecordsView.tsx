import {
  duration,
  humanDay,
  shortTime,
  statusLabels,
  type Entry,
  type Items,
  type Lang,
  type Member,
  type Shift,
} from '../../shared/client';
import {Button,InlineLoadingPill,PersonCell,StatusBadge} from './components';
import {dict} from './i18n';
import {Icon,type IconName} from './icons';

export function RecordsView({
  data,
  lang,
  refreshing = false,
  employees,
  shifts,
  employee,
  day,
  status,
  page,
  onEmployee,
  onDay,
  onStatus,
  onClearFilters,
  onPage,
  onSelectEntry,
}: {
  data: Items;
  lang: Lang;
  refreshing?: boolean;
  employees: Member[];
  shifts: Shift[];
  employee: string;
  day: string;
  status: string;
  page: number;
  onEmployee: (v: string) => void;
  onDay: (v: string) => void;
  onStatus: (v: string) => void;
  onClearFilters: () => void;
  onPage: (p: number) => void;
  onSelectEntry: (e: Entry) => void;
}) {
  const t = dict[lang];
  const nameOf = (id: string) => employees.find(u => u.id === id)?.name ?? t.common.employeeFallback;
  const shiftOf = (id: string | null) => (id ? shifts.find(s => s.id === id) : undefined);
  const prevIcon: IconName = lang === 'ar' ? 'ChevronRight' : 'ChevronLeft';
  const nextIcon: IconName = lang === 'ar' ? 'ChevronLeft' : 'ChevronRight';

  return (
    <div className="grid gap-4">
      <div className="card flex flex-wrap items-end gap-3 p-3.5 sm:p-4">
        <label className="min-w-[160px] flex-1 sm:flex-none">
          {t.records.employee}
          <select aria-label={t.records.employee} value={employee} onChange={e => onEmployee(e.target.value)}>
            <option value="">{t.records.allStaff}</option>
            {employees.map(p => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>

        <label className="min-w-[160px] flex-1 sm:flex-none">
          {t.records.date}
          <input type="date" value={day} onChange={e => onDay(e.target.value)} />
        </label>

        <label className="min-w-[155px] flex-1 sm:flex-none">
          {t.records.status}
          <select aria-label={t.records.status} value={status} onChange={e => onStatus(e.target.value)}>
            <option value="">{t.records.all}</option>
            <option value="open">{t.records.open}</option>
            {Object.entries(statusLabels[lang]).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <Button variant="quiet" onclick={onClearFilters} className="min-h-11">
          <Icon name="RotateCcw" className="h-4 w-4" />
          {t.records.clearFilters}
        </Button>

        {refreshing && (
          <div className="ms-auto self-center">
            <InlineLoadingPill lang={lang} />
          </div>
        )}
      </div>

      <div className="card overflow-hidden">
        {data.items.length ? (
          <>
            <div className="table-scroll hidden overflow-x-auto md:block" tabIndex={0} role="region" aria-label={t.screens[1]}>
              <table className="w-full min-w-[620px]">
                <thead>
                  <tr>
                    <th>{t.records.columns.employee}</th>
                    <th>{t.records.columns.planned}</th>
                    <th>{t.records.columns.clockIn}</th>
                    <th>{t.records.columns.clockOut}</th>
                    <th>{t.records.columns.net}</th>
                    <th>{t.records.columns.overtime}</th>
                    <th>{t.records.columns.status}</th>
                    <th className="text-center">{t.records.columns.action}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map(e => {
                    const s = shiftOf(e.shift_id);
                    return (
                      <tr key={e.id} className="transition-colors hover:bg-hover/65">
                        <td>
                          <PersonCell name={nameOf(e.user_id)} id={e.user_id} sub={humanDay(e.clock_in, lang)} size="sm" />
                        </td>
                        <td>
                          <bdi>{s ? `${shortTime(s.planned_start)} – ${shortTime(s.planned_end)}` : '—'}</bdi>
                        </td>
                        <td>
                          <bdi>{shortTime(e.clock_in)}</bdi>
                        </td>
                        <td>
                          <bdi>{shortTime(e.clock_out)}</bdi>
                        </td>
                        <td className="font-semibold">
                          <bdi>{duration(e.netSeconds, e.netSeconds < 60 && e.netSeconds > 0)}</bdi>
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
                          <StatusBadge entry={e} lang={lang} />
                        </td>
                        <td className="text-center">
                          <Button variant="link" onclick={() => onSelectEntry(e)}>
                            <span>{t.common.details}</span>
                            <Icon name={nextIcon} className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-line md:hidden">
              {data.items.map(e => {
                const s = shiftOf(e.shift_id);
                return (
                  <div key={e.id} className="grid gap-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <PersonCell name={nameOf(e.user_id)} id={e.user_id} sub={humanDay(e.clock_in, lang)} size="sm" />
                      <StatusBadge entry={e} lang={lang} />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 rounded-[10px] border border-line bg-subtle/45 p-3 text-xs">
                      <div>
                        <span className="block text-[11px] text-muted">{t.records.columns.planned}</span>
                        <b className="font-semibold text-ink tabular-nums">
                          <bdi>{s ? `${shortTime(s.planned_start)} – ${shortTime(s.planned_end)}` : '—'}</bdi>
                        </b>
                      </div>
                      <div>
                        <span className="block text-[11px] text-muted">{t.records.columns.clockIn} / {t.records.columns.clockOut}</span>
                        <b className="font-semibold text-ink tabular-nums">
                          <bdi>{shortTime(e.clock_in)} → {shortTime(e.clock_out)}</bdi>
                        </b>
                      </div>
                      <div>
                        <span className="block text-[11px] text-muted">{t.records.columns.net}</span>
                        <b className="font-semibold text-ink tabular-nums">
                          <bdi>{duration(e.netSeconds, e.netSeconds < 60 && e.netSeconds > 0)}</bdi>
                        </b>
                      </div>
                      <div>
                        <span className="block text-[11px] text-muted">{t.records.columns.overtime}</span>
                        <b className="font-semibold text-ink tabular-nums">
                          <bdi>{e.overtimeSeconds > 0 ? `+${duration(e.overtimeSeconds)}` : '—'}</bdi>
                        </b>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Button variant="link" onclick={() => onSelectEntry(e)}>
                        <span>{t.common.details}</span>
                        <Icon name={nextIcon} className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="grid justify-items-center gap-2 p-10 text-center">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-subtle text-muted">
              <Icon name="ListChecks" className="h-5 w-5" />
            </span>
            <p className="font-semibold text-ink">{t.records.empty}</p>
            <p className="text-xs text-muted">{t.records.emptyHint}</p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3.5">
          <small className="text-[13px] text-muted">{t.records.totalRecords(data.total)}</small>
          <div className="flex gap-2">
            <Button disabled={page === 1} onclick={() => onPage(page - 1)} className="min-h-9 px-3 text-xs">
              <Icon name={prevIcon} className="h-4 w-4" />
              {t.records.previous}
            </Button>
            <Button disabled={page * 12 >= data.total} onclick={() => onPage(page + 1)} className="min-h-9 px-3 text-xs">
              {t.records.next}
              <Icon name={nextIcon} className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
