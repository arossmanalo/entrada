import { arr, bool, obj, str, strOrNull } from './parse';
import { supabase, unwrap } from './supabase';
import { parsePublicEvent, type PublicEvent } from './types';

/** Null when the link is wrong or the event is still a draft. */
export async function getPublicEvent(slug: string): Promise<PublicEvent | null> {
  const data: unknown = unwrap(await supabase.rpc('public_event', { p_slug: slug }));
  return data === null ? null : parsePublicEvent(data);
}

export interface SelfCheckInResult {
  firstName: string;
  alreadyCheckedIn: boolean;
  registeredNow: boolean;
  ticketToken: string | null;
}

export async function selfCheckIn(slug: string, fullName: string, email: string | null): Promise<SelfCheckInResult> {
  const data: unknown = unwrap(
    await supabase.rpc('self_check_in', { p_slug: slug, p_full_name: fullName, p_email: email }),
  );
  const o = obj(data, 'check-in result');
  return {
    firstName: str(o, 'first_name'),
    alreadyCheckedIn: bool(o, 'already_checked_in'),
    registeredNow: bool(o, 'registered_now'),
    ticketToken: strOrNull(o, 'ticket_token'),
  };
}

export interface RememberedCheckInResult {
  firstName: string;
  alreadyCheckedIn: boolean;
}

/** Venue QR on a phone that remembers the guest's ticket: check in without typing. */
export async function rememberedCheckIn(slug: string, token: string): Promise<RememberedCheckInResult> {
  const data: unknown = unwrap(await supabase.rpc('remembered_check_in', { p_slug: slug, p_token: token }));
  const o = obj(data, 'check-in result');
  return { firstName: str(o, 'first_name'), alreadyCheckedIn: bool(o, 'already_checked_in') };
}

export interface PublicTicket {
  fullName: string;
  groupLabel: string | null;
  ticketToken: string;
  checkedInAt: string | null;
}

export async function getPublicTicket(slug: string, token: string): Promise<PublicTicket | null> {
  const data: unknown = unwrap(await supabase.rpc('public_ticket', { p_slug: slug, p_token: token }));
  if (data === null) return null;
  const o = obj(data, 'ticket');
  return {
    fullName: str(o, 'full_name'),
    groupLabel: strOrNull(o, 'group_label'),
    ticketToken: str(o, 'ticket_token'),
    checkedInAt: strOrNull(o, 'checked_in_at'),
  };
}

export interface Arrival {
  firstName: string;
  checkedInAt: string;
}

export async function getRecentArrivals(slug: string, limit = 12): Promise<Arrival[]> {
  const data: unknown = unwrap(await supabase.rpc('public_recent_arrivals', { p_slug: slug, p_limit: limit }));
  return arr(data, 'arrivals').map((row) => {
    const o = obj(row, 'arrival');
    return { firstName: str(o, 'first_name'), checkedInAt: str(o, 'checked_in_at') };
  });
}

export interface TicketScanResult {
  guestId: string;
  fullName: string;
  groupLabel: string | null;
  alreadyCheckedIn: boolean;
  checkedInAt: string;
}

/** Admin only: check in whoever holds this ticket. */
export async function ticketCheckIn(eventId: string, token: string): Promise<TicketScanResult> {
  const data: unknown = unwrap(await supabase.rpc('ticket_check_in', { p_event_id: eventId, p_token: token }));
  const o = obj(data, 'scan result');
  return {
    guestId: str(o, 'guest_id'),
    fullName: str(o, 'full_name'),
    groupLabel: strOrNull(o, 'group_label'),
    alreadyCheckedIn: bool(o, 'already_checked_in'),
    checkedInAt: str(o, 'checked_in_at'),
  };
}
