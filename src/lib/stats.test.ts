import { describe, expect, it } from 'vitest';
import { bucketArrivals, bucketMinutesFor, countByGroup, NO_GROUP, percent } from './stats';

describe('bucketArrivals', () => {
  it('counts per window and keeps empty windows in between', () => {
    const buckets = bucketArrivals(
      ['2027-01-01T10:01:00Z', '2027-01-01T10:14:00Z', '2027-01-01T10:46:00Z'],
      15,
    );
    expect(buckets.map((b) => b.count)).toEqual([2, 0, 0, 1]);
    expect(new Date(buckets[0]!.start).toISOString()).toBe('2027-01-01T10:00:00.000Z');
  });

  it('handles no arrivals and bad timestamps', () => {
    expect(bucketArrivals([], 15)).toEqual([]);
    expect(bucketArrivals(['nope'], 15)).toEqual([]);
  });

  it('puts a single arrival in one bucket', () => {
    expect(bucketArrivals(['2027-01-01T10:01:00Z'], 15)).toHaveLength(1);
  });
});

describe('bucketMinutesFor', () => {
  it('grows the window with the span', () => {
    expect(bucketMinutesFor(['2027-01-01T10:00:00Z', '2027-01-01T11:00:00Z'])).toBe(5);
    expect(bucketMinutesFor(['2027-01-01T10:00:00Z', '2027-01-01T18:00:00Z'])).toBe(15);
    expect(bucketMinutesFor(['2027-01-01T00:00:00Z', '2027-01-03T00:00:00Z'])).toBe(120);
    expect(bucketMinutesFor([])).toBe(15);
  });
});

describe('countByGroup', () => {
  it('groups, counts check-ins and sorts by size', () => {
    const result = countByGroup([
      { groupLabel: 'IT', checkedInAt: 'x' },
      { groupLabel: 'Sales', checkedInAt: null },
      { groupLabel: 'Sales', checkedInAt: 'x' },
      { groupLabel: null, checkedInAt: null },
    ]);
    expect(result).toEqual([
      { group: 'Sales', total: 2, checkedIn: 1 },
      { group: 'IT', total: 1, checkedIn: 1 },
      { group: NO_GROUP, total: 1, checkedIn: 0 },
    ]);
  });
});

describe('percent', () => {
  it('avoids dividing by zero', () => {
    expect(percent(0, 0)).toBe(0);
    expect(percent(1, 3)).toBe(33);
  });
});
