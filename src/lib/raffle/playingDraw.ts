import { READY_MS } from './drawLength';
import type { DrawStatus } from './eligibility';

/** Time for the main screen to hear of a new draw and fetch it. */
const HEARD_MS = 1500;

/** A draw the main screen is playing, until `until` on this device's clock. */
export interface PlayingDraw {
  drawId: string;
  prizeId: string;
  until: number;
}

/**
 * When a draw started at `startedAt` is over on the main screen, even one that is slow to load.
 * Late is better than early: until then the draw can be stopped, and its winner isn't told.
 */
export function playsUntil(startedAt: number, seconds: number): number {
  return startedAt + HEARD_MS + READY_MS + seconds * 1000;
}

interface Row {
  id: string;
  prizeId: string;
  drawnAt: string;
  status: DrawStatus;
}

/**
 * The newest draw that was still playing when the page loaded its draws, so a reloaded page or
 * a second device can stop it too. A server clock ahead of this one can't stretch it past one
 * draw's length after loading.
 */
export function playingWhenLoaded(
  draws: readonly Row[],
  prizes: readonly { id: string; drawSeconds: number }[],
  loadedAt: number,
): PlayingDraw | null {
  const playing = draws.flatMap((draw) => {
    const prize = prizes.find((row) => row.id === draw.prizeId);
    if (!prize || draw.status !== 'won') return [];
    const until = playsUntil(Math.min(Date.parse(draw.drawnAt), loadedAt), prize.drawSeconds);
    return until > loadedAt ? [{ drawId: draw.id, prizeId: draw.prizeId, until }] : [];
  });
  return playing.reduce<PlayingDraw | null>((last, draw) => (last && last.until > draw.until ? last : draw), null);
}
