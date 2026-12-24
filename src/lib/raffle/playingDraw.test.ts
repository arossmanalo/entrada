import { describe, expect, it } from 'vitest';
import { playingWhenLoaded, playsUntil } from './playingDraw';

const DRAWN = Date.parse('2026-12-27T10:00:00Z');
const prizes = [{ id: 'tv', drawSeconds: 12 }];
const draw = (id: string, at: number, status: 'won' | 'claimed' | 'forfeited' = 'won') => ({
  id,
  prizeId: 'tv',
  drawnAt: new Date(at).toISOString(),
  status,
});

describe('playingWhenLoaded', () => {
  it('finds a draw the main screen is still playing', () => {
    expect(playingWhenLoaded([draw('a', DRAWN)], prizes, DRAWN + 5000)).toEqual({
      drawId: 'a',
      prizeId: 'tv',
      until: playsUntil(DRAWN, 12),
    });
  });

  it('is still playing when the screen took its longest to start', () => {
    expect(playingWhenLoaded([draw('a', DRAWN)], prizes, DRAWN + 7000 + 11_000)?.drawId).toBe('a');
  });

  it('leaves out draws that are over, claimed or a no-show', () => {
    expect(playingWhenLoaded([draw('a', DRAWN)], prizes, DRAWN + 60_000)).toBeNull();
    expect(playingWhenLoaded([draw('a', DRAWN, 'claimed')], prizes, DRAWN + 1000)).toBeNull();
    expect(playingWhenLoaded([draw('a', DRAWN, 'forfeited')], prizes, DRAWN + 1000)).toBeNull();
  });

  it('takes the newest of two', () => {
    expect(playingWhenLoaded([draw('b', DRAWN + 3000), draw('a', DRAWN)], prizes, DRAWN + 5000)?.drawId).toBe('b');
  });

  it('does not run on when the server clock is ahead', () => {
    expect(playingWhenLoaded([draw('a', DRAWN + 3_600_000)], prizes, DRAWN)?.until).toBe(playsUntil(DRAWN, 12));
  });
});
