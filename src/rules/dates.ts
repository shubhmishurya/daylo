const DAY_MS = 86_400_000;

/** Today's date for someone in this time zone, such as "2026-12-23". */
export function todayIn(timeZone: string, now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
}

/** Days since 1970-01-01. The only place where a day becomes a number. */
function toDayNumber(day: string): number {
  return Date.parse(`${day}T00:00:00Z`) / DAY_MS;
}

export function addDays(day: string, count: number): string {
  return new Date((toDayNumber(day) + count) * DAY_MS).toISOString().slice(0, 10);
}

/** Both ends count: the 23rd to the 24th is 2. */
export function daysInclusive(from: string, to: string): number {
  return toDayNumber(to) - toDayNumber(from) + 1;
}

/** The end of a six-month goal: the day before the same date six months later. */
export function sixMonthEnd(start: string): string {
  const [year, month, day] = start.split("-").map(Number);
  // Months count from 0 here, so day 0 of month + 6 is the last day of the sixth month after the start.
  const lastDay = new Date(Date.UTC(year, month + 6, 0));
  lastDay.setUTCDate(Math.min(day, lastDay.getUTCDate()));
  return addDays(lastDay.toISOString().slice(0, 10), -1);
}
