// Local-time date helpers working on millisecond timestamps.

export function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function addDays(ts: number, days: number): number {
  const d = new Date(ts);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

export function startOfMonth(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  d.setDate(1);
  return d.getTime();
}

export function addMonths(ts: number, months: number): number {
  const d = new Date(ts);
  d.setMonth(d.getMonth() + months);
  return d.getTime();
}

/** Monday as first day of the week (common in Morocco and France). */
export function startOfWeek(ts: number): number {
  const d = new Date(startOfDay(ts));
  const day = (d.getDay() + 6) % 7; // 0 = Monday
  d.setDate(d.getDate() - day);
  return d.getTime();
}

export function startOfYear(ts: number): number {
  const d = new Date(startOfDay(ts));
  d.setMonth(0, 1);
  return d.getTime();
}

export type PeriodKey = 'today' | 'yesterday' | 'week' | 'month' | 'year' | 'all' | 'custom';

export interface Range {
  from: number | null;
  to: number | null; // exclusive
}

export function periodRange(key: PeriodKey, custom?: Range, now: number = Date.now()): Range {
  const today = startOfDay(now);
  switch (key) {
    case 'today':
      return { from: today, to: addDays(today, 1) };
    case 'yesterday':
      return { from: addDays(today, -1), to: today };
    case 'week':
      return { from: startOfWeek(now), to: addDays(today, 1) };
    case 'month':
      return { from: startOfMonth(now), to: addDays(today, 1) };
    case 'year':
      return { from: startOfYear(now), to: addDays(today, 1) };
    case 'custom':
      return custom ?? { from: today, to: addDays(today, 1) };
    default:
      return { from: null, to: null };
  }
}

export function sameDay(a: number, b: number) {
  return startOfDay(a) === startOfDay(b);
}
