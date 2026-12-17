const timezone = 'Africa/Cairo';

export function seconds(startIso: string, endIso: string): number {
  return Math.max(0, Math.floor((Date.parse(endIso) - Date.parse(startIso)) / 1000));
}

export function cairoDay(value: string | Date): string {
  const fields = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(value));
  return ['year', 'month', 'day'].map((key) => fields.find((field) => field.type === key)!.value).join('-');
}

export function moveDay(date: string, days: number): string {
  return new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
}

export function periodBounds(date: string, period: 'day' | 'week' | 'month') {
  if (period === 'day') {
    return { from: date, to: date };
  }
  if (period === 'week') {
    const from = moveDay(date, -new Date(date).getUTCDay());
    return { from, to: moveDay(from, 6) };
  }
  const from = `${date.slice(0, 7)}-01`;
  const next = new Date(from);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { from, to: moveDay(next.toISOString().slice(0, 10), -1) };
}

export function inRange(day: string, from?: string, to?: string): boolean {
  return (!from || day >= from) && (!to || day <= to);
}

export function conflict(startA: string, endA: string, startB: string, endB: string): boolean {
  return Date.parse(startA) < Date.parse(endB) && Date.parse(startB) < Date.parse(endA);
}
