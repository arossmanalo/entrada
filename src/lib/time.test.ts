import { describe, expect, it } from 'vitest';
import { eventDay, isValidTimeZone, utcIsoToZonedLocal, zonedLocalToUtcIso, formatDuration } from './time';

describe('zoned time conversion', () => {
  it('converts Manila local time (UTC+8, no DST)', () => {
    expect(zonedLocalToUtcIso('2027-01-15T18:30', 'Asia/Manila')).toBe('2027-01-15T10:30:00.000Z');
    expect(utcIsoToZonedLocal('2027-01-15T10:30:00.000Z', 'Asia/Manila')).toBe('2027-01-15T18:30');
  });

  it('handles daylight saving zones', () => {
    expect(zonedLocalToUtcIso('2027-07-04T20:00', 'America/New_York')).toBe('2027-07-05T00:00:00.000Z');
    expect(zonedLocalToUtcIso('2027-01-04T20:00', 'America/New_York')).toBe('2027-01-05T01:00:00.000Z');
  });

  it('round-trips across the date line', () => {
    const iso = zonedLocalToUtcIso('2027-03-01T00:15', 'Pacific/Auckland');
    expect(iso).not.toBeNull();
    expect(utcIsoToZonedLocal(iso, 'Pacific/Auckland')).toBe('2027-03-01T00:15');
  });

  it('rejects malformed input', () => {
    expect(zonedLocalToUtcIso('', 'Asia/Manila')).toBeNull();
    expect(zonedLocalToUtcIso('2027-01-15', 'Asia/Manila')).toBeNull();
    expect(utcIsoToZonedLocal(null, 'Asia/Manila')).toBe('');
    expect(utcIsoToZonedLocal('nonsense', 'Asia/Manila')).toBe('');
  });

  it('validates time zones', () => {
    expect(isValidTimeZone('Asia/Manila')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
  });
});

describe('formatDuration', () => {
  it('shows minutes and seconds, adding hours when needed', () => {
    expect([0, 5, 75, 600, 3725, -3].map(formatDuration)).toEqual(['0:00', '0:05', '1:15', '10:00', '1:02:05', '0:00']);
  });
});

describe('eventDay', () => {
  it('gives the day where the event is held, not where the screen is', () => {
    expect(eventDay('2026-12-26T17:00:00Z', 'Asia/Manila')).toEqual({ day: '27', month: 'December', year: '2026' });
    expect(eventDay(null, 'Asia/Manila')).toBeNull();
  });
});
