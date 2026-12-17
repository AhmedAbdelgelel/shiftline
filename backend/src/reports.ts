import { decorate, defaultRule } from './attendance';
import type { Break, Tx } from './model';
import { cairoDay, inRange, periodBounds } from './time';

export type ReportQuery = {
  period: 'day' | 'week' | 'month';
  date: string;
  employeeId?: string;
};

export async function summary(tx: Tx, query: ReportQuery, now: string) {
  const { from, to } = periodBounds(query.date, query.period);
  const entries = await tx.read('time_entries', query.employeeId ? { user_id: query.employeeId } : {});
  const names = new Map((await tx.read('profiles')).map((profile) => [profile.id, profile.name]));
  const shifts = new Map((await tx.read('shifts')).map((shift) => [shift.id, shift]));

  const breaksByEntry = new Map<string, Break[]>();
  for (const item of await tx.read('breaks')) {
    const list = breaksByEntry.get(item.time_entry_id) ?? [];
    list.push(item);
    breaksByEntry.set(item.time_entry_id, list);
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

  return { from, to, rows, totals, live, lateToday };
}

function escapeCsvCell(value: string | number): string {
  const safe = String(value).replace(/^[=+@\-\t\r\n]/, "'$&").replaceAll('"', '""');
  return `"${safe}"`;
}

export function toCsv(report: Awaited<ReturnType<typeof summary>>): string {
  const header = ['date', 'employee_id', 'employee', 'work_seconds', 'overtime_seconds', 'late_arrivals'];
  const rows = report.rows.map((row) => [
    row.date,
    row.user_id,
    row.name,
    row.netSeconds,
    row.overtimeSeconds,
    row.late,
  ]);
  const lines = [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  return `\ufeff${lines}\r\n`;
}
