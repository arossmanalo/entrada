import { isMissingSchema } from './errors';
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

/**
 * Guests pass the venue QR's code and their phone's id, which the server lets check in one
 * guest per event; the signed-in host passes neither and may check anyone in.
 */
export async function selfCheckIn(
  slug: string,
  fullName: string,
  email: string | null,
  code: string | null,
  deviceId: string | null,
): Promise<SelfCheckInResult> {
  const typed = { p_slug: slug, p_full_name: fullName, p_email: email };
  let result = await supabase.rpc('self_check_in', { ...typed, p_code: code, p_device: deviceId });
  // Before the one-guest-per-phone migration (0021) the server doesn't know the phone's id,
  // and before the venue QR one (0016) it doesn't know the code either.
  if (result.error && isMissingSchema(result.error)) {
    result = await supabase.rpc('self_check_in', { ...typed, p_code: code });
  }
  if (result.error && isMissingSchema(result.error)) {
    result = await supabase.rpc('self_check_in', typed);
  }
  const o = obj(unwrap(result), 'check-in result');
  return {
    firstName: str(o, 'first_name'),
    alreadyCheckedIn: bool(o, 'already_checked_in'),
    registeredNow: bool(o, 'registered_now'),
    ticketToken: strOrNull(o, 'ticket_token'),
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
