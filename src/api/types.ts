import { parseEventTheme, type EventTheme } from '../lib/theme/eventTheme';
import { DRAW_SECONDS } from '../lib/raffle/drawLength';
import type { DrawStatus } from '../lib/raffle/eligibility';
import { bool, embeddedOne, num, obj, oneOf, str, strOrNull } from './parse';

export const EVENT_STATUSES = ['draft', 'open', 'closed'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const GUEST_SOURCES = ['imported', 'walk_in', 'self'] as const;
export type GuestSource = (typeof GUEST_SOURCES)[number];

export const CHECK_IN_METHODS = ['qr_ticket', 'self', 'staff'] as const;
export type CheckInMethod = (typeof CHECK_IN_METHODS)[number];

export const DRAW_STATUSES = ['won', 'claimed', 'forfeited'] as const satisfies readonly DrawStatus[];

export interface EventRow {
  id: string;
  slug: string;
  name: string;
  startsAt: string | null;
  venue: string | null;
  timezone: string;
  status: EventStatus;
  theme: EventTheme;
  logoPath: string | null;
  bannerPath: string | null;
  selfCheckinEnabled: boolean;
  excludePreviousWinners: boolean;
  raffleSound: boolean;
  /** Carried by the venue QR; null until the venue QR migration has run. */
  checkinCode: string | null;
  createdAt: string;
}

export function parseEvent(value: unknown): EventRow {
  const o = obj(value, 'event');
  return {
    id: str(o, 'id'),
    slug: str(o, 'slug'),
    name: str(o, 'name'),
    startsAt: strOrNull(o, 'starts_at'),
    venue: strOrNull(o, 'venue'),
    timezone: str(o, 'timezone'),
    status: oneOf(o, 'status', EVENT_STATUSES),
    theme: parseEventTheme(o.theme),
    logoPath: strOrNull(o, 'logo_path'),
    bannerPath: strOrNull(o, 'banner_path'),
    selfCheckinEnabled: bool(o, 'self_checkin_enabled'),
    excludePreviousWinners: bool(o, 'exclude_previous_winners'),
    // Absent until migration 0024 has run: the sounds are on then.
    raffleSound: o.raffle_sound !== false,
    checkinCode: strOrNull(o, 'checkin_code'),
    createdAt: str(o, 'created_at'),
  };
}

export interface GuestRow {
  id: string;
  eventId: string;
  fullName: string;
  email: string | null;
  groupLabel: string | null;
  ticketToken: string;
  source: GuestSource;
  createdAt: string;
  checkInId: string | null;
  checkedInAt: string | null;
  checkInMethod: CheckInMethod | null;
}

export function parseGuest(value: unknown): GuestRow {
  const o = obj(value, 'guest');
  const checkIn = embeddedOne(o.check_ins, 'check-in');
  return {
    id: str(o, 'id'),
    eventId: str(o, 'event_id'),
    fullName: str(o, 'full_name'),
    email: strOrNull(o, 'email'),
    groupLabel: strOrNull(o, 'group_label'),
    ticketToken: str(o, 'ticket_token'),
    source: oneOf(o, 'source', GUEST_SOURCES),
    createdAt: str(o, 'created_at'),
    checkInId: checkIn ? str(checkIn, 'id') : null,
    checkedInAt: checkIn ? str(checkIn, 'checked_in_at') : null,
    checkInMethod: checkIn ? oneOf(checkIn, 'method', CHECK_IN_METHODS) : null,
  };
}

export interface PrizeRow {
  id: string;
  eventId: string;
  name: string;
  description: string | null;
  quantity: number;
  sortOrder: number;
  groupLabel: string | null;
  /** How long the draw plays on the main screen (migration 0019). */
  drawSeconds: number;
  imagePath: string | null;
  /** Only the top `quizTop` players of this quiz can win (migration 0013). */
  quizId: string | null;
  quizTop: number | null;
}

export function parsePrize(value: unknown): PrizeRow {
  const o = obj(value, 'prize');
  return {
    id: str(o, 'id'),
    eventId: str(o, 'event_id'),
    name: str(o, 'name'),
    description: strOrNull(o, 'description'),
    quantity: num(o, 'quantity'),
    sortOrder: num(o, 'sort_order'),
    groupLabel: strOrNull(o, 'group_label'),
    drawSeconds: o.draw_seconds === undefined ? DRAW_SECONDS.usual : num(o, 'draw_seconds'),
    imagePath: strOrNull(o, 'image_path'),
    quizId: o.quiz_id === undefined ? null : strOrNull(o, 'quiz_id'),
    quizTop: o.quiz_top === undefined || o.quiz_top === null ? null : num(o, 'quiz_top'),
  };
}

export interface DrawRow {
  id: string;
  eventId: string;
  prizeId: string;
  guestId: string;
  guestName: string;
  guestGroup: string | null;
  animation: string;
  drawnAt: string;
  status: DrawStatus;
}

export function parseDraw(value: unknown): DrawRow {
  const o = obj(value, 'draw');
  const guest = embeddedOne(o.guests, 'draw guest');
  return {
    id: str(o, 'id'),
    eventId: str(o, 'event_id'),
    prizeId: str(o, 'prize_id'),
    guestId: str(o, 'guest_id'),
    guestName: guest ? str(guest, 'full_name') : 'Unknown guest',
    guestGroup: guest ? strOrNull(guest, 'group_label') : null,
    animation: str(o, 'animation'),
    drawnAt: str(o, 'drawn_at'),
    status: oneOf(o, 'status', DRAW_STATUSES),
  };
}

/** Public, guest-free view of an event (from `public_event`). */
export interface PublicEvent {
  name: string;
  slug: string;
  startsAt: string | null;
  venue: string | null;
  timezone: string;
  status: EventStatus;
  theme: EventTheme;
  logoPath: string | null;
  bannerPath: string | null;
  selfCheckinEnabled: boolean;
  /** Guests need the venue QR's code to check themselves in (false on older databases). */
  checkinLocked: boolean;
  checkedInCount: number;
}

export function parsePublicEvent(value: unknown): PublicEvent {
  const o = obj(value, 'event');
  return {
    name: str(o, 'name'),
    slug: str(o, 'slug'),
    startsAt: strOrNull(o, 'starts_at'),
    venue: strOrNull(o, 'venue'),
    timezone: str(o, 'timezone'),
    status: oneOf(o, 'status', EVENT_STATUSES),
    theme: parseEventTheme(o.theme),
    logoPath: strOrNull(o, 'logo_path'),
    bannerPath: strOrNull(o, 'banner_path'),
    selfCheckinEnabled: bool(o, 'self_checkin_enabled'),
    checkinLocked: o.checkin_locked === true,
    checkedInCount: num(o, 'checked_in_count'),
  };
}
