import type { Column } from './csv';

export interface AttendanceGuest {
  fullName: string;
  email: string | null;
  groupLabel: string | null;
  source: 'imported' | 'walk_in' | 'self';
  checkedInAt: string | null;
  checkInMethod: 'qr_ticket' | 'self' | 'staff' | null;
}

export interface WinnerDraw {
  prizeId: string;
  guestName: string;
  guestGroup: string | null;
  drawnAt: string;
  status: 'won' | 'claimed' | 'forfeited';
}

export interface ExportPrize {
  id: string;
  name: string;
  sortOrder: number;
}

const METHOD_LABEL = { qr_ticket: 'QR ticket', self: 'Self check-in', staff: 'Staff' } as const;
const SOURCE_LABEL = { imported: 'Imported list', walk_in: 'Walk-in', self: 'Self check-in' } as const;
const STATUS_LABEL = { won: 'Won', claimed: 'Claimed', forfeited: 'No-show' } as const;

/** "2026-12-18 09:05" in the event's own time zone, which is what organisers read. */
export function exportTime(iso: string | null, timeZone: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')}`;
}

export function attendanceColumns(timeZone: string): Column<AttendanceGuest>[] {
  return [
    { header: 'Name', value: (guest) => guest.fullName },
    { header: 'Email', value: (guest) => guest.email },
    { header: 'Group', value: (guest) => guest.groupLabel },
    { header: 'Status', value: (guest) => (guest.checkedInAt ? 'Checked in' : 'Not checked in') },
    { header: `Checked in at (${timeZone})`, value: (guest) => exportTime(guest.checkedInAt, timeZone) },
    { header: 'Check-in method', value: (guest) => (guest.checkInMethod ? METHOD_LABEL[guest.checkInMethod] : null) },
    { header: 'Added from', value: (guest) => SOURCE_LABEL[guest.source] },
  ];
}

/** Checked-in guests first in arrival order, then everyone else by name. */
export function attendanceRows<T extends AttendanceGuest>(guests: readonly T[], checkedInOnly: boolean): T[] {
  const rows = checkedInOnly ? guests.filter((guest) => guest.checkedInAt !== null) : [...guests];
  return rows.sort((a, b) => {
    if (a.checkedInAt && b.checkedInAt) return a.checkedInAt.localeCompare(b.checkedInAt);
    if (a.checkedInAt) return -1;
    if (b.checkedInAt) return 1;
    return a.fullName.localeCompare(b.fullName);
  });
}

export function winnerColumns(timeZone: string, prizes: readonly ExportPrize[]): Column<WinnerDraw>[] {
  const names = new Map(prizes.map((prize) => [prize.id, prize.name]));
  return [
    { header: 'Prize', value: (draw) => names.get(draw.prizeId) ?? 'Deleted prize' },
    { header: 'Winner', value: (draw) => draw.guestName },
    { header: 'Group', value: (draw) => draw.guestGroup },
    { header: `Drawn at (${timeZone})`, value: (draw) => exportTime(draw.drawnAt, timeZone) },
    { header: 'Status', value: (draw) => STATUS_LABEL[draw.status] },
  ];
}

/** In stage order: by prize position, then by when each winner was drawn. */
export function winnerRows<T extends WinnerDraw>(draws: readonly T[], prizes: readonly ExportPrize[]): T[] {
  const order = new Map(prizes.map((prize) => [prize.id, prize.sortOrder]));
  const position = (draw: WinnerDraw) => order.get(draw.prizeId) ?? Number.MAX_SAFE_INTEGER;
  return [...draws].sort((a, b) => position(a) - position(b) || a.drawnAt.localeCompare(b.drawnAt));
}
