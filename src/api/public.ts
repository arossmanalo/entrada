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
 * Guests pass the venue QR's code; the signed-in host passes none and may check anyone in.
 * Before the venue QR migration has run, the server only knows the call without a code.
 */
export async function selfCheckIn(
  slug: string,
  fullName: string,
  email: string | null,
  code: string | null,
): Promise<SelfCheckInResult> {
  let result = await supabase.rpc('self_check_in', {
    p_slug: slug,
    p_full_name: fullName,
    p_email: email,
    p_code: code,
  });
  if (result.error && isMissingSchema(result.error)) {
    result = await supabase.rpc('self_check_in', { p_slug: slug, p_full_name: fullName, p_email: email });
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
