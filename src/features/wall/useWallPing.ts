import { useEffect, useRef } from 'react';
import { supabase } from '../../api/supabase';

/** Refetches are spaced at least this far apart, however many pings arrive. */
const MIN_GAP_MS = 800;

/**
 * Calls `onChange` when the database announces a change on this event's wall channel.
 * The channel is public, so anyone holding the publishable key can send to it: the
 * message body is never shown, it only prompts a refetch through the database.
 */
export function useWallPing(slug: string, events: readonly string[], onChange: () => void) {
  const handler = useRef(onChange);
  useEffect(() => {
    handler.current = onChange;
  });
  const eventKey = events.join(',');

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const ping = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        handler.current();
      }, MIN_GAP_MS);
    };
    let channel = supabase.channel(`wall:${slug}`);
    for (const event of eventKey.split(',')) {
      channel = channel.on('broadcast', { event }, ping);
    }
    channel.subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [slug, eventKey]);
}
