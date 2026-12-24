import { useEffect, useMemo, useState } from 'react';
import type { DrawRow, PrizeRow } from '../../api/types';
import { playingWhenLoaded, type PlayingDraw } from '../../lib/raffle/playingDraw';

interface Loaded {
  draws: readonly DrawRow[];
  prizes: readonly PrizeRow[];
  loadedAt: number;
}

/**
 * The draw the main screen is playing, or null. `started` is the last one made from this page,
 * timed by this device's own clock, so it holds even when that clock is wrong.
 */
export function usePlayingDraw(loaded: Loaded | null, started: PlayingDraw | null): PlayingDraw | null {
  const [now, setNow] = useState(() => Date.now());
  const found = useMemo(() => {
    if (!loaded) return null;
    const others = loaded.draws.filter((draw) => draw.id !== started?.drawId);
    return playingWhenLoaded(others, loaded.prizes, loaded.loadedAt);
  }, [loaded, started]);
  const latest = started && (!found || started.until >= found.until) ? started : found;
  const until = latest?.until ?? null;

  useEffect(() => {
    if (until === null) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, until - Date.now()) + 20);
    return () => clearTimeout(timer);
  }, [until]);

  return latest && latest.until > now ? latest : null;
}
