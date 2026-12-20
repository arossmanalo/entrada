import { describe, expect, it } from 'vitest';
import { addDays, addMonths, formatClock, monthGrid, parseIsoDate, quarterHours } from './calendar';

describe('monthGrid', () => {
  it('starts on the Sunday on or before the 1st and fills whole weeks', () => {
    // 1 March 2026 is a Sunday; 31 days need five rows.
    const march = monthGrid(2026, 3);
    expect(march[0]?.[0]).toEqual({ year: 2026, month: 3, day: 1, inMonth: true });
    expect(march).toHaveLength(5);
    expect(march.every((week) => week.length === 7)).toBe(true);
  });

  it('pads with the days of the months around it', () => {
    // 1 May 2026 is a Friday.
    const may = monthGrid(2026, 5);
    expect(may[0]?.[0]).toEqual({ year: 2026, month: 4, day: 26, inMonth: false });
    expect(may[0]?.[5]).toEqual({ year: 2026, month: 5, day: 1, inMonth: true });
    expect(may.at(-1)?.at(-1)?.inMonth).toBe(false);
  });

  it('knows leap February', () => {
    const days = (year: number) => monthGrid(year, 2).flat().filter((cell) => cell.inMonth).length;
    expect(days(2028)).toBe(29);
    expect(days(2026)).toBe(28);
    expect(days(2100)).toBe(28);
  });
});

describe('moving through dates', () => {
  it('rolls over months and years', () => {
    expect(addDays({ year: 2026, month: 12, day: 31 }, 1)).toEqual({ year: 2027, month: 1, day: 1 });
    expect(addDays({ year: 2027, month: 1, day: 3 }, -7)).toEqual({ year: 2026, month: 12, day: 27 });
    expect(addMonths({ year: 2026, month: 12, day: 15 }, 1)).toEqual({ year: 2027, month: 1, day: 15 });
    expect(addMonths({ year: 2026, month: 1, day: 15 }, -1)).toEqual({ year: 2025, month: 12, day: 15 });
  });

  it('keeps a month-end day inside a shorter month', () => {
    expect(addMonths({ year: 2028, month: 1, day: 31 }, 1)).toEqual({ year: 2028, month: 2, day: 29 });
  });
});

describe('parseIsoDate', () => {
  it('reads the date part of a local date-time', () => {
    expect(parseIsoDate('2026-03-14T18:30')).toEqual({ year: 2026, month: 3, day: 14 });
  });

  it('refuses dates that do not exist', () => {
    expect(parseIsoDate('')).toBeNull();
    expect(parseIsoDate('2026-02-30')).toBeNull();
    expect(parseIsoDate('2026-13-01')).toBeNull();
  });
});

describe('times', () => {
  it('lists the quarter hours and reads them on a 12-hour clock', () => {
    expect(quarterHours()).toHaveLength(96);
    expect(formatClock('00:00')).toBe('12:00 AM');
    expect(formatClock('12:15')).toBe('12:15 PM');
    expect(formatClock('18:30')).toBe('6:30 PM');
  });
});
