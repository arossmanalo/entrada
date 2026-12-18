import { useEffect, useRef } from 'react';
import { num, obj, str } from '../../api/parse';
import { supabase } from '../../api/supabase';

export interface WallArrival {
  firstName: string;
  count: number;
  at: string;
}

/** Public broadcast sent by the database on every check-in (first names only). */
export function useWallFeed(slug: string, onArrival: (arrival: WallArrival) => void) {
  const handler = useRef(onArrival);
  useEffect(() => {
    handler.current = onArrival;
  });

  useEffect(() => {
    const channel = supabase
      .channel(`wall:${slug}`)
      .on('broadcast', { event: 'check_in' }, (message) => {
        const payload = obj(message.payload, 'wall message');
        handler.current({ firstName: str(payload, 'first_name'), count: num(payload, 'count'), at: str(payload, 'at') });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [slug]);
}
