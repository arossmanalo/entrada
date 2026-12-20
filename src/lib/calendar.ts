/**
 * Calendar maths on plain year/month/day numbers. Nothing here uses the browser's time zone,
 * so a date picked for an event in another zone never slips a day.
 */

/** A calendar date. `month` is 1 to 12. */
export type CalendarDate = { year: number; month: number; day: number };

export type CalendarCell = CalendarDate & { inMonth: boolean };

function toUtc({ year, month, day }: CalendarDate): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

function fromUtc(date: Date): CalendarDate {
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addDays(date: CalendarDate, days: number): CalendarDate {
  const next = toUtc(date);
  next.setUTCDate(next.getUTCDate() + days);
  return fromUtc(next);
}

/** The same day in another month, kept inside that month (31 Jan + 1 month is 28 or 29 Feb). */
export function addMonths(date: CalendarDate, months: number): CalendarDate {
  const index = date.year * 12 + (date.month - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return { year, month, day: Math.min(date.day, daysInMonth(year, month)) };
}

/** 0 is Sunday. */
export function weekday(date: CalendarDate): number {
  return toUtc(date).getUTCDay();
}

export function sameDate(a: CalendarDate, b: CalendarDate): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

/** Whole weeks, Sunday first, covering the month; days of the months around it fill the edges. */
export function monthGrid(year: number, month: number): CalendarCell[][] {
  const first: CalendarDate = { year, month, day: 1 };
  const start = addDays(first, -weekday(first));
  const cellCount = Math.ceil((weekday(first) + daysInMonth(year, month)) / 7) * 7;
  return Array.from({ length: cellCount / 7 }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => {
      const date = addDays(start, week * 7 + day);
      return { ...date, inMonth: date.month === month };
    }),
  );
}

const pad = (value: number) => String(value).padStart(2, '0');

export function formatIsoDate({ year, month, day }: CalendarDate): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Reads the date part of `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm`; null when it isn't a real date. */
export function parseIsoDate(value: string): CalendarDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  const date = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  if (date.month < 1 || date.month > 12 || date.day < 1 || date.day > daysInMonth(date.year, date.month)) {
    return null;
  }
  return date;
}

/** "Saturday 14 March 2026", or the short form "Sat 14 Mar 2026". */
export function formatLongDate(date: CalendarDate, style: 'long' | 'short' = 'long'): string {
  return new Intl.DateTimeFormat('en-PH', {
    weekday: style,
    day: 'numeric',
    month: style,
    year: 'numeric',
    timeZone: 'UTC',
  }).format(toUtc(date));
}

export function formatMonthTitle(year: number, month: number): string {
  return new Intl.DateTimeFormat('en-PH', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    toUtc({ year, month, day: 1 }),
  );
}

/** "6:30 PM" for "18:30". */
export function formatClock(time: string): string {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  const suffix = hours < 12 ? 'AM' : 'PM';
  return `${hours % 12 === 0 ? 12 : hours % 12}:${pad(minutes)} ${suffix}`;
}

/** Every quarter hour of the day as "HH:mm". */
export function quarterHours(): string[] {
  return Array.from({ length: 96 }, (_, index) => `${pad(Math.floor(index / 4))}:${pad((index % 4) * 15)}`);
}
