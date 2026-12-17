import { randomUUID } from 'node:crypto';
import { ensure, type Break, type Entry, type Identity, type Rule, type Shift, type Tx } from './model';
import { cairoDay, conflict, seconds } from './time';

export const defaultRule: Rule = {
  id: 1,
  min_work_minutes: 360,
  required_break_minutes: 30,
};

export function decorate(
  entry: Entry,
  breaks: Break[],
  shift: Shift | undefined,
  now: string,
  rule: Rule,
) {
  const breakSeconds = breaks.reduce((sum, item) => sum + seconds(item.start_at, item.end_at ?? now), 0);
  const netSeconds = Math.max(0, seconds(entry.clock_in, entry.clock_out ?? now) - breakSeconds);
  const overtimeSeconds = shift ? Math.max(0, netSeconds - seconds(shift.planned_start, shift.planned_end)) : 0;

  return {
    ...entry,
    breaks: breaks.sort((left, right) => left.start_at.localeCompare(right.start_at)),
    netSeconds,
    breakSeconds,
    overtimeSeconds,
    late: Boolean(shift) && Date.parse(entry.clock_in) > Date.parse(shift!.planned_start),
    breakWarning:
      netSeconds >= rule.min_work_minutes * 60 && breakSeconds < rule.required_break_minutes * 60,
  };
}

export async function viewEntry(tx: Tx, entry: Entry, now: string) {
  const breaks = await tx.read('breaks', { time_entry_id: entry.id });
  const shift = entry.shift_id ? (await tx.read('shifts', { id: entry.shift_id }))[0] : undefined;
  const rule = (await tx.read('break_rules', { id: 1 }))[0] ?? defaultRule;
  return decorate(entry, breaks, shift, now, rule);
}

export async function viewEntries(tx: Tx, entries: Entry[], now: string) {
  if (!entries.length) {
    return [];
  }
  const rule = (await tx.read('break_rules', { id: 1 }))[0] ?? defaultRule;
  const breaksByEntry = new Map<string, Break[]>();
  for (const item of await tx.read('breaks')) {
    const list = breaksByEntry.get(item.time_entry_id) ?? [];
    list.push(item);
    breaksByEntry.set(item.time_entry_id, list);
  }
  const hasShiftLinks = entries.some((entry) => entry.shift_id);
  const shiftsById = hasShiftLinks
    ? new Map((await tx.read('shifts')).map((shift) => [shift.id, shift]))
    : new Map<string, Shift>();

  return entries.map((entry) =>
    decorate(
      entry,
      breaksByEntry.get(entry.id) ?? [],
      entry.shift_id ? shiftsById.get(entry.shift_id) : undefined,
      now,
      rule,
    ),
  );
}

async function openEntry(tx: Tx, user: Identity) {
  return (await tx.read('time_entries', { user_id: user.id, clock_out: null }))[0];
}

export async function clockIn(tx: Tx, user: Identity, now: string) {
  ensure(!(await openEntry(tx, user)), 409, 'You are already clocked in. Clock out before starting a new shift.');

  const todayShifts = (await tx.read('shifts', { user_id: user.id, cancelled: false })).filter(
    (shift) => cairoDay(shift.planned_start) === cairoDay(now),
  );
  const nowMs = Date.parse(now);
  const activeShift = todayShifts.find(
    (shift) => Date.parse(shift.planned_start) <= nowMs && Date.parse(shift.planned_end) > nowMs,
  );
  const nearestShift = todayShifts.sort(
    (left, right) =>
      Math.abs(Date.parse(left.planned_start) - nowMs) - Math.abs(Date.parse(right.planned_start) - nowMs),
  )[0];
  const matchedShift = activeShift ?? nearestShift;

  const entry: Entry = {
    id: randomUUID(),
    user_id: user.id,
    shift_id: matchedShift?.id ?? null,
    clock_in: now,
    clock_out: null,
    status: 'pending',
    corrected_by: null,
    correction_note: null,
  };

  await tx.write('time_entries', entry);
  return viewEntry(tx, entry, now);
}

async function ownOpenEntry(tx: Tx, user: Identity, entryId: string) {
  const [entry] = await tx.read('time_entries', { id: entryId, user_id: user.id });
  ensure(entry, 404, 'Attendance record was not found.');
  ensure(!entry.clock_out, 409, 'This attendance record is already closed.');
  return entry;
}

export async function startBreak(tx: Tx, user: Identity, entryId: string, now: string) {
  const entry = await ownOpenEntry(tx, user, entryId);
  const openBreaks = await tx.read('breaks', { time_entry_id: entryId, end_at: null });
  ensure(!openBreaks.length, 409, 'A break is already running. End your current break first.');

  await tx.write('breaks', {
    id: randomUUID(),
    time_entry_id: entryId,
    start_at: now,
    end_at: null,
  });
  return viewEntry(tx, entry, now);
}

export async function endBreak(tx: Tx, user: Identity, breakId: string, now: string) {
  const [item] = await tx.read('breaks', { id: breakId });
  ensure(item, 404, 'Break record was not found.');

  const entry = await ownOpenEntry(tx, user, item.time_entry_id);
  ensure(!item.end_at, 409, 'This break has already been ended.');

  await tx.write('breaks', { ...item, end_at: now });
  return viewEntry(tx, entry, now);
}

export async function clockOut(tx: Tx, user: Identity, now: string) {
  const entry = await openEntry(tx, user);
  ensure(entry, 409, 'You are not currently clocked in.');

  const openBreaks = await tx.read('breaks', { time_entry_id: entry.id, end_at: null });
  ensure(!openBreaks.length, 409, 'End your running break before clocking out.');
  ensure(Date.parse(now) > Date.parse(entry.clock_in), 409, 'Clock-out time must be after clock-in time.');

  entry.clock_out = now;
  await tx.write('time_entries', entry);
  return viewEntry(tx, entry, now);
}

export async function review(
  tx: Tx,
  user: Identity,
  entryId: string,
  now: string,
  changes?: Pick<Entry, 'clock_in' | 'clock_out' | 'correction_note'>,
) {
  const [entry] = await tx.read('time_entries', { id: entryId });
  ensure(entry, 404, 'Attendance record was not found.');
  ensure(entry.clock_out, 409, 'Cannot review an active shift until the employee clocks out.');
  ensure(entry.status !== 'approved', 409, 'This attendance entry is already approved and locked.');

  if (changes) {
    const { clock_in: startIso, clock_out: endIso } = changes;
    ensure(endIso && Date.parse(startIso) < Date.parse(endIso), 400, 'Clock-out time must be after clock-in time.');
    ensure(Date.parse(endIso) <= Date.parse(now), 400, 'Clock-out time cannot be in the future.');

    const entryBreaks = await tx.read('breaks', { time_entry_id: entryId });
    const breakOutOfWindow = entryBreaks.some(
      (item) =>
        Date.parse(item.start_at) < Date.parse(startIso) ||
        !item.end_at ||
        Date.parse(item.end_at) > Date.parse(endIso),
    );
    ensure(!breakOutOfWindow, 400, 'Corrected shift window must contain all recorded breaks.');

    const peerEntries = await tx.read('time_entries', { user_id: entry.user_id });
    const overlapsPeer = peerEntries.some(
      (other) => other.id !== entryId && conflict(startIso, endIso, other.clock_in, other.clock_out ?? now),
    );
    ensure(!overlapsPeer, 409, 'Time entry overlaps another recorded entry for this employee.');

    Object.assign(entry, changes, { status: 'corrected', corrected_by: user.id });
  } else {
    entry.status = 'approved';
  }

  await tx.write('time_entries', entry);
  return viewEntry(tx, entry, now);
}
