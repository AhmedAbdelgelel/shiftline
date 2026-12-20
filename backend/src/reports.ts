import { decorate, defaultRule } from './attendance';
import type { Break, Tx } from './model';
import { cairoDay, inRange, periodBounds } from './time';

export type ReportQuery = {
  period: 'day' | 'week' | 'month';
  date: string;
  employeeId?: string;
  includePending?: boolean;
};

export async function summary(tx: Tx, query: ReportQuery, now: string) {
  const { from, to } = periodBounds(query.date, query.period);
  const entries = await tx.read('time_entries', query.employeeId ? { user_id: query.employeeId } : {});
  const names = new Map((await tx.read('profiles')).map((profile) => [profile.id, profile.name]));
  const shiftIds = [...new Set(entries.map((entry) => entry.shift_id).filter((id): id is string => Boolean(id)))];
  const shifts = shiftIds.length
    ? new Map((await tx.read('shifts', { id: shiftIds })).map((shift) => [shift.id, shift]))
    : new Map();

  const entryIds = entries.map((entry) => entry.id);
  const breaksByEntry = new Map<string, Break[]>();
  if (entryIds.length) {
    for (const item of await tx.read('breaks', { time_entry_id: entryIds })) {
      const list = breaksByEntry.get(item.time_entry_id) ?? [];
      list.push(item);
      breaksByEntry.set(item.time_entry_id, list);
    }
  }

  const rule = (await tx.read('break_rules', { id: 1 }))[0] ?? defaultRule;

  const live = entries
    .filter((entry) => !entry.clock_out)
    .map((entry) => ({
      id: entry.id,
      name: names.get(entry.user_id) ?? entry.user_id,
      clock_in: entry.clock_in,
      onBreak: (breaksByEntry.get(entry.id) ?? []).some((item) => !item.end_at),
    }));

  const groups = new Map<
    string,
    { date: string; user_id: string; name: string; netSeconds: number; overtimeSeconds: number; late: number }
  >();
  let lateToday = 0;
  let pendingCount = 0;
  const today = cairoDay(now);

  for (const entry of entries) {
    const day = cairoDay(entry.clock_in);
    if (day !== today && (!entry.clock_out || !inRange(day, from, to))) {
      continue;
    }
    const shift = entry.shift_id ? shifts.get(entry.shift_id) : undefined;
    const decorated = decorate(entry, breaksByEntry.get(entry.id) ?? [], shift, now, rule);
    if (day === today && decorated.late) {
      lateToday++;
    }
    if (!entry.clock_out || !inRange(day, from, to)) {
      continue;
    }
    if (entry.status === 'pending') {
      pendingCount++;
      if (!query.includePending) {
        continue;
      }
    }
    const key = `${day}/${entry.user_id}`;
    const existing = groups.get(key) ?? {
      date: day,
      user_id: entry.user_id,
      name: names.get(entry.user_id) ?? entry.user_id,
      netSeconds: 0,
      overtimeSeconds: 0,
      late: 0,
    };
    existing.netSeconds += decorated.netSeconds;
    existing.overtimeSeconds += decorated.overtimeSeconds;
    existing.late += Number(decorated.late);
    groups.set(key, existing);
  }

  const rows = [...groups.values()].sort(
    (left, right) => left.date.localeCompare(right.date) || left.name.localeCompare(right.name),
  );
  const totals = rows.reduce(
    (acc, row) => ({
      netSeconds: acc.netSeconds + row.netSeconds,
      overtimeSeconds: acc.overtimeSeconds + row.overtimeSeconds,
      late: acc.late + row.late,
    }),
    { netSeconds: 0, overtimeSeconds: 0, late: 0 },
  );

  return { from, to, rows, totals, live, lateToday, pendingCount };
}

export type Report = Awaited<ReturnType<typeof summary>>;

export type CsvMeta = {
  period: ReportQuery['period'];
  /** Name of the filtered employee; omit for "All employees". */
  employeeName?: string;
  /** ISO timestamp the export was produced at. */
  generatedAt: string;
  /** Name of the manager who requested the export, when known. */
  generatedBy?: string;
};

/** A numeric cell, written unquoted and never touched by the formula guard. */
type Num = { num: string };
type Cell = string | number | Num;

const timezone = 'Africa/Cairo';
const periodLabels: Record<ReportQuery['period'], string> = { day: 'Daily', week: 'Weekly', month: 'Monthly' };

const isNum = (cell: Cell): cell is Num => typeof cell === 'object';
const num = (value: number | string): Num => ({ num: String(value) });

/** RFC 4180 quoting; strings starting with a formula trigger are neutralised, numbers are not. */
export function escapeCsvCell(cell: Cell): string {
  if (typeof cell === 'number') {
    return String(cell);
  }
  if (isNum(cell)) {
    return cell.num;
  }
  const safe = cell.replace(/^[=+@\-\t\r\n]/, "'$&");
  return /[",\r\n]|^\s|\s$/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Whole minutes, rounded to nearest, shown as H:MM (hours may exceed 24). */
export function formatHm(totalSeconds: number): string {
  const minutes = Math.round(Math.max(0, totalSeconds) / 60);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}

export function formatHours(totalSeconds: number): string {
  return (Math.max(0, totalSeconds) / 3600).toFixed(2);
}

function weekday(day: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' }).format(new Date(`${day}T12:00:00Z`));
}

function localStamp(iso: string): string {
  const fields = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const get = (type: string) => fields.find((field) => field.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
}

export function reportFilename(period: ReportQuery['period'], from: string, to: string): string {
  return `shiftline-attendance-${period}-${from}_to_${to}.csv`;
}

type Totals = { netSeconds: number; overtimeSeconds: number; late: number };

function measures(totals: Totals): Cell[] {
  return [
    formatHm(totals.netSeconds),
    num(formatHours(totals.netSeconds)),
    formatHm(totals.overtimeSeconds),
    num(formatHours(totals.overtimeSeconds)),
    totals.late,
  ];
}

/** Pure builder: report data + metadata in, Excel/Sheets friendly CSV text out. */
export function toCsv(report: Report, meta: CsvMeta): string {
  const rows = [...report.rows].sort(
    (left, right) => left.date.localeCompare(right.date) || left.name.localeCompare(right.name),
  );

  const perEmployee = new Map<string, Totals & { name: string; days: number }>();
  const dates = new Set<string>();
  for (const row of rows) {
    dates.add(row.date);
    const entry = perEmployee.get(row.user_id) ?? { name: row.name, days: 0, netSeconds: 0, overtimeSeconds: 0, late: 0 };
    entry.days += 1;
    entry.netSeconds += row.netSeconds;
    entry.overtimeSeconds += row.overtimeSeconds;
    entry.late += row.late;
    perEmployee.set(row.user_id, entry);
  }
  const grand = rows.reduce<Totals>(
    (acc, row) => ({
      netSeconds: acc.netSeconds + row.netSeconds,
      overtimeSeconds: acc.overtimeSeconds + row.overtimeSeconds,
      late: acc.late + row.late,
    }),
    { netSeconds: 0, overtimeSeconds: 0, late: 0 },
  );
  const average = rows.length ? grand.netSeconds / rows.length : 0;

  const lines: Cell[][] = [
    ['ShiftLine — Attendance report'],
    ['Period type', periodLabels[meta.period]],
    ['Period', `${report.from} to ${report.to} (inclusive)`],
    ['Employee', meta.employeeName ?? 'All employees'],
    ['Time zone', timezone],
    ['Generated at', localStamp(meta.generatedAt)],
    ...(meta.generatedBy ? [['Generated by', meta.generatedBy] as Cell[]] : []),
    [],
    ['Summary'],
    ['Employees', perEmployee.size],
    ['Working days recorded', dates.size],
    ['Total worked hours', num(formatHours(grand.netSeconds))],
    ['Total overtime hours', num(formatHours(grand.overtimeSeconds))],
    ['Late arrivals', grand.late],
    ['Average hours per employee-day', num(formatHours(average))],
    [],
    ['Daily detail'],
    [
      'Date',
      'Weekday',
      'Employee',
      'Worked (H:MM)',
      'Worked (decimal hours)',
      'Overtime (H:MM)',
      'Overtime (decimal hours)',
      'Late arrivals',
      'Employee ID',
    ],
    ...(rows.length
      ? rows.map((row): Cell[] => [row.date, weekday(row.date), row.name, ...measures(row), row.user_id])
      : [['No records for this period']]),
    [],
    ['Totals per employee'],
    [
      'Employee',
      'Days worked',
      'Worked (H:MM)',
      'Worked (decimal hours)',
      'Overtime (H:MM)',
      'Overtime (decimal hours)',
      'Late arrivals',
    ],
    ...[...perEmployee.values()]
      .sort((left, right) => left.name.localeCompare(right.name))
      .map((entry): Cell[] => [entry.name, entry.days, ...measures(entry)]),
    ['Grand total', rows.length, ...measures(grand)],
  ];

  return `\ufeff${lines.map((line) => line.map(escapeCsvCell).join(',')).join('\r\n')}\r\n`;
}
