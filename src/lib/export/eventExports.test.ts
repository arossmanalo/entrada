import { describe, expect, it } from 'vitest';
import { toCsv } from './csv';
import {
  attendanceColumns,
  attendanceRows,
  exportTime,
  winnerColumns,
  winnerRows,
  type AttendanceGuest,
  type WinnerDraw,
} from './eventExports';

const guest = (overrides: Partial<AttendanceGuest>): AttendanceGuest => ({
  fullName: 'Ana Reyes',
  email: null,
  groupLabel: null,
  source: 'imported',
  checkedInAt: null,
  checkInMethod: null,
  ...overrides,
});

describe('exportTime', () => {
  it('formats in the event time zone, 24-hour', () => {
    expect(exportTime('2026-12-18T01:05:00Z', 'Asia/Manila')).toBe('2026-12-18 09:05');
    expect(exportTime('2026-12-18T16:30:00Z', 'Asia/Manila')).toBe('2026-12-19 00:30');
  });

  it('is blank for a missing or broken time', () => {
    expect(exportTime(null, 'Asia/Manila')).toBe('');
    expect(exportTime('not a date', 'Asia/Manila')).toBe('');
  });
});

describe('attendance export', () => {
  const guests = [
    guest({ fullName: 'Zed' }),
    guest({ fullName: 'Late', checkedInAt: '2026-12-18T02:00:00Z', checkInMethod: 'staff', source: 'walk_in' }),
    guest({ fullName: 'Ana' }),
    guest({ fullName: 'Early', checkedInAt: '2026-12-18T01:00:00Z', checkInMethod: 'qr_ticket' }),
  ];

  it('lists arrivals in order, then the rest by name', () => {
    expect(attendanceRows(guests, false).map((g) => g.fullName)).toEqual(['Early', 'Late', 'Ana', 'Zed']);
  });

  it('can leave out guests who did not come', () => {
    expect(attendanceRows(guests, true).map((g) => g.fullName)).toEqual(['Early', 'Late']);
  });

  it('writes readable labels', () => {
    const csv = toCsv(attendanceRows(guests, true), attendanceColumns('Asia/Manila'));
    expect(csv).toContain('Early,,,Checked in,2026-12-18 09:00,QR ticket,Imported list');
    expect(csv).toContain('Late,,,Checked in,2026-12-18 10:00,Staff,Walk-in');
  });
});

describe('winners export', () => {
  const prizes = [
    { id: 'p2', name: 'Grand prize', sortOrder: 1 },
    { id: 'p1', name: 'Mug', sortOrder: 0 },
  ];
  const draw = (overrides: Partial<WinnerDraw>): WinnerDraw => ({
    prizeId: 'p1',
    guestName: 'Ana',
    guestGroup: null,
    drawnAt: '2026-12-18T03:00:00Z',
    status: 'won',
    ...overrides,
  });

  it('follows the stage order of prizes, then draw time', () => {
    const rows = winnerRows(
      [
        draw({ prizeId: 'p2', guestName: 'Grand' }),
        draw({ guestName: 'Second', drawnAt: '2026-12-18T03:05:00Z' }),
        draw({ guestName: 'First' }),
        draw({ prizeId: 'gone', guestName: 'Orphan' }),
      ],
      prizes,
    );
    expect(rows.map((row) => row.guestName)).toEqual(['First', 'Second', 'Grand', 'Orphan']);
  });

  it('names the prize and marks no-shows', () => {
    const csv = toCsv([draw({ status: 'forfeited' }), draw({ prizeId: 'gone' })], winnerColumns('Asia/Manila', prizes));
    expect(csv).toContain('Mug,Ana,,2026-12-18 11:00,No-show');
    expect(csv).toContain('Deleted prize,Ana');
  });
});
