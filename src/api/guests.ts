import type { ImportedGuest } from '../lib/import/mapColumns';
import { obj, str, strOrNull } from './parse';
import { fetchAllPages, supabase, unwrap } from './supabase';
import { parseGuest, type GuestRow, type GuestSource } from './types';

const GUEST_COLUMNS = 'id, event_id, full_name, email, group_label, ticket_token, source, created_at, check_ins(id, checked_in_at, method)';

export async function listGuests(eventId: string): Promise<GuestRow[]> {
  const rows = await fetchAllPages((from, to) =>
    supabase.from('guests').select(GUEST_COLUMNS).eq('event_id', eventId).order('full_name').order('id').range(from, to),
  );
  return rows.map(parseGuest);
}

export interface NewGuest {
  fullName: string;
  email: string | null;
  groupLabel: string | null;
}

export async function addGuest(eventId: string, guest: NewGuest, source: GuestSource): Promise<GuestRow> {
  const row = { event_id: eventId, full_name: guest.fullName, email: guest.email, group_label: guest.groupLabel, source };
  return parseGuest(unwrap(await supabase.from('guests').insert(row).select(GUEST_COLUMNS).single()));
}

/** Insert in chunks so a large list never hits request size limits. Returns how many were added. */
/** Inserts the guests and returns the new rows' ids with their names and emails. */
export async function importGuests(
  eventId: string,
  guests: readonly ImportedGuest[],
  onProgress?: (done: number) => void,
): Promise<{ id: string; fullName: string; email: string | null }[]> {
  const chunkSize = 500;
  let done = 0;
  const inserted: { id: string; fullName: string; email: string | null }[] = [];
  for (let start = 0; start < guests.length; start += chunkSize) {
    const rows = guests.slice(start, start + chunkSize).map((guest) => ({
      event_id: eventId,
      full_name: guest.fullName,
      email: guest.email,
      group_label: guest.groupLabel,
      source: 'imported' as const,
    }));
    for (const row of unwrap(await supabase.from('guests').insert(rows).select('id, full_name, email')) ?? []) {
      const o = obj(row, 'imported guest');
      inserted.push({ id: str(o, 'id'), fullName: str(o, 'full_name'), email: strOrNull(o, 'email') });
    }
    done += rows.length;
    onProgress?.(done);
  }
  return inserted;
}

export async function updateGuest(id: string, guest: NewGuest): Promise<void> {
  unwrap(
    await supabase
      .from('guests')
      .update({ full_name: guest.fullName, email: guest.email, group_label: guest.groupLabel })
      .eq('id', id),
  );
}

export async function deleteGuest(id: string): Promise<void> {
  unwrap(await supabase.from('guests').delete().eq('id', id));
}

/** Staff check-in from the guest list. A second call is a no-op. */
export async function checkInGuest(eventId: string, guestId: string): Promise<void> {
  unwrap(
    await supabase
      .from('check_ins')
      .upsert({ event_id: eventId, guest_id: guestId, method: 'staff' }, { onConflict: 'guest_id', ignoreDuplicates: true }),
  );
}

export async function undoCheckIn(guestId: string): Promise<void> {
  unwrap(await supabase.from('check_ins').delete().eq('guest_id', guestId));
}
