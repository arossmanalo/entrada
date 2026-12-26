import { useEffect, useRef } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { countThisPage } from '../api/connections';
import { supabase } from '../api/supabase';

/** Refetches are spaced at least this far apart, however many pings arrive. */
const MIN_GAP_MS = 800;

/** For moments the room is waiting on, whose pings only the host or one guest can cause. */
export const QUICK_GAP_MS = 60;

/** A channel with no listeners left stays open this long, in case another page part joins. */
const CLOSE_DELAY_MS = 2000;

/**
 * What the crowd does. The database sends these on a channel of their own (migration 0022), so
 * 200 guests voting at once don't each set off a message to 200 phones.
 */
const CROWD_KINDS: ReadonlySet<string> = new Set(['check_in', 'poll_vote', 'quiz_answer', 'qna_crowd']);

type Listener = (kind: string) => void;

/**
 * One subscription per channel, shared by every hook on the page. The client hands
 * back the same channel for the same name, so two separate subscriptions would trip over
 * each other: the second subscribes an already joined channel, and either one leaving
 * removes it for both.
 */
const shared = new Map<
  string,
  { channel: RealtimeChannel; listeners: Set<Listener>; closing: ReturnType<typeof setTimeout> | null }
>();

function listen(topic: string, listener: Listener): () => void {
  let entry = shared.get(topic);
  if (!entry) {
    const listeners = new Set<Listener>();
    const channel = supabase
      .channel(topic)
      .on('broadcast', { event: '*' }, (message) => {
        for (const each of listeners) each(message.event);
      });
    channel.subscribe();
    countThisPage();
    entry = { channel, listeners, closing: null };
    shared.set(topic, entry);
  }
  const current = entry;
  if (current.closing) clearTimeout(current.closing);
  current.closing = null;
  current.listeners.add(listener);
  return () => {
    current.listeners.delete(listener);
    if (current.listeners.size > 0) return;
    // Removing is asynchronous; closing at once would hand a quick remount the dying channel.
    current.closing = setTimeout(() => {
      shared.delete(topic);
      void supabase.removeChannel(current.channel);
    }, CLOSE_DELAY_MS);
  };
}

/**
 * Calls `onChange` with the kinds of change the database announced on this event's wall
 * channel (gathered over a short window). The channel is public, so anyone holding the
 * publishable key can send to it: the message body is never shown, it only prompts a
 * refetch through the database.
 */
export function useWallPing(
  slug: string,
  events: readonly string[],
  onChange: (kinds: Set<string>) => void,
  gapMs = MIN_GAP_MS,
) {
  const handler = useRef(onChange);
  useEffect(() => {
    handler.current = onChange;
  });
  const eventKey = events.join(',');

  useEffect(() => {
    const wanted = new Set(eventKey.split(','));
    let timer: ReturnType<typeof setTimeout> | null = null;
    let kinds = new Set<string>();
    const onKind = (kind: string) => {
      if (!wanted.has(kind)) return;
      kinds.add(kind);
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        const batch = kinds;
        kinds = new Set();
        handler.current(batch);
      }, gapMs);
    };
    // Before migration 0022 everything still arrives on the first one.
    const topics = [`wall:${slug}`];
    if ([...wanted].some((kind) => CROWD_KINDS.has(kind))) topics.push(`wall:${slug}:crowd`);
    const stops = topics.map((topic) => listen(topic, onKind));
    return () => {
      if (timer) clearTimeout(timer);
      for (const stop of stops) stop();
    };
  }, [slug, eventKey, gapMs]);
}
