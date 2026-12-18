import { isMissingSchema } from './errors';
import { num, obj, str, strOrNull, type Obj } from './parse';
import { supabase, unwrap } from './supabase';

export interface SeatTable {
  id: string;
  name: string;
  capacity: number | null;
}

export interface SeatGuest {
  id: string;
  fullName: string;
  groupLabel: string | null;
  tableId: string | null;
}

export type SeatingResult = { kind: 'ok'; tables: SeatTable[]; guests: SeatGuest[] } | { kind: 'unavailable' };

export async function loadSeating(eventId: string): Promise<SeatingResult> {
  const [tables, guests] = await Promise.all([
    supabase.from('seat_tables').select('id, name, capacity, sort_order').eq('event_id', eventId).order('sort_order').order('name'),
    supabase.from('guests').select('id, full_name, group_label, table_id').eq('event_id', eventId).order('full_name'),
  ]);
  if ([tables.error, guests.error].some((error) => error && isMissingSchema(error))) return { kind: 'unavailable' };
  return {
    kind: 'ok',
    tables: (unwrap(tables) ?? []).map((row) => {
      const o = obj(row, 'table');
      return { id: str(o, 'id'), name: str(o, 'name'), capacity: o.capacity === null ? null : num(o, 'capacity') };
    }),
    guests: (unwrap(guests) ?? []).map((row) => {
      const o: Obj = obj(row, 'guest');
      return {
        id: str(o, 'id'),
        fullName: str(o, 'full_name'),
        groupLabel: strOrNull(o, 'group_label'),
        tableId: strOrNull(o, 'table_id'),
      };
    }),
  };
}

export async function addSeatTable(eventId: string, name: string, capacity: number | null, sortOrder: number): Promise<void> {
  unwrap(await supabase.from('seat_tables').insert({ event_id: eventId, name, capacity, sort_order: sortOrder }));
}

export async function updateSeatTable(id: string, name: string, capacity: number | null): Promise<void> {
  unwrap(await supabase.from('seat_tables').update({ name, capacity }).eq('id', id));
}

/** Guests at the table keep their place in the list but lose the table. */
export async function deleteSeatTable(id: string): Promise<void> {
  unwrap(await supabase.from('seat_tables').delete().eq('id', id));
}

export async function setGuestTable(guestId: string, tableId: string | null): Promise<void> {
  unwrap(await supabase.from('guests').update({ table_id: tableId }).eq('id', guestId));
}

/** Assign by table name (creating tables as needed); used after importing a table column. */
export async function assignTablesByName(eventId: string, assignments: readonly { guestId: string; table: string | null }[]): Promise<void> {
  unwrap(
    await supabase.rpc('assign_tables', {
      p_event_id: eventId,
      p_assignments: assignments.map((a) => ({ guest_id: a.guestId, table: a.table })),
    }),
  );
}
