import { useEffect, useRef } from 'react';
import { countThisPage } from '../api/connections';
import { obj, oneOf, str } from '../api/parse';
import { supabase } from '../api/supabase';
import { CHECK_IN_METHODS, type CheckInMethod } from '../api/types';

export interface CheckInChange {
  kind: 'insert';
  id: string;
  guestId: string;
  checkedInAt: string;
  method: CheckInMethod;
}

export interface CheckInRemoval {
  kind: 'delete';
  id: string;
}

/**
 * Admin-only live feed of check-ins for one event (row changes, filtered by RLS).
 * Deletes only carry the check-in id.
 */
export function useCheckInFeed(eventId: string, onChange: (change: CheckInChange | CheckInRemoval) => void) {
  const handler = useRef(onChange);
  useEffect(() => {
    handler.current = onChange;
  });

  useEffect(() => {
    const channel = supabase
      .channel(`check-ins:${eventId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'check_ins', filter: `event_id=eq.${eventId}` },
        (payload) => {
          const row = obj(payload.new, 'check-in');
          handler.current({
            kind: 'insert',
            id: str(row, 'id'),
            guestId: str(row, 'guest_id'),
            checkedInAt: str(row, 'checked_in_at'),
            method: oneOf(row, 'method', CHECK_IN_METHODS),
          });
        },
      )
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'check_ins' }, (payload) => {
        const row = obj(payload.old, 'removed check-in');
        handler.current({ kind: 'delete', id: str(row, 'id') });
      })
      .subscribe();
    countThisPage();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [eventId]);
}
