import { describe, expect, it } from 'vitest';
import { drawOnStage, pendingReveals, seededDecoys } from './screenReveal';

const draw = (id: string, drawnAt: string, status: 'won' | 'claimed' | 'forfeited' = 'won') => ({
  id,
  drawnAt,
  status,
});

describe('pendingReveals', () => {
  it('plays only draws made after the screen opened, oldest first', () => {
    const draws = [draw('b', '2026-12-27T10:02:00Z'), draw('old', '2026-12-27T09:00:00Z'), draw('a', '2026-12-27T10:01:00Z')];
    expect(pendingReveals(draws, new Set(['old']), new Set()).map((d) => d.id)).toEqual(['a', 'b']);
  });

  it('skips draws already played and no-shows', () => {
    const draws = [draw('a', '2026-12-27T10:01:00Z'), draw('b', '2026-12-27T10:02:00Z', 'forfeited')];
    expect(pendingReveals(draws, new Set(), new Set(['a']))).toEqual([]);
  });
});

describe('drawOnStage', () => {
  const first = { ...draw('a', '2026-12-27T10:01:00Z'), prizeId: 'tv' };
  const second = { ...draw('b', '2026-12-27T10:02:00Z'), prizeId: 'fan' };
  const seen = { id: 'a', seen: true };

  it('plays the queue in order when nothing has landed', () => {
    expect(drawOnStage([first, second], [first, second], null, 'tv')).toBe(first);
  });

  it('keeps a winner up until they have been seen, then plays the next draw', () => {
    expect(drawOnStage([first, second], [second], { id: 'a', seen: false }, 'fan')).toBe(first);
    expect(drawOnStage([first, second], [second], seen, 'fan')).toBe(second);
  });

  it('leaves the winner up while their prize is on screen, claimed or not', () => {
    expect(drawOnStage([first], [], seen, 'tv')).toBe(first);
    const claimed = { ...first, status: 'claimed' as const };
    expect(drawOnStage([claimed], [], seen, 'tv')).toBe(claimed);
  });

  it('gives the stage back for another prize or a no-show', () => {
    expect(drawOnStage([first], [], seen, 'fan')).toBeNull();
    const noShow = { ...first, status: 'forfeited' as const };
    expect(drawOnStage([noShow], [], { id: 'a', seen: false }, 'tv')).toBeNull();
  });

  it('never brings a past winner back on its own', () => {
    expect(drawOnStage([first], [], null, 'tv')).toBeNull();
  });
});

describe('seededDecoys', () => {
  const names = ['Ana', 'Ben', 'Cara', 'Dan', 'Eve', 'Ana'];

  it('leaves out the winner and repeats', () => {
    const decoys = seededDecoys(names, 'Ben', 'draw-1', 10);
    expect(decoys).not.toContain('Ben');
    expect(new Set(decoys).size).toBe(decoys.length);
    expect(decoys).toHaveLength(4);
  });

  it('gives the same names for the same draw and caps the count', () => {
    expect(seededDecoys(names, 'Ben', 'draw-1', 2)).toEqual(seededDecoys(names, 'Ben', 'draw-1', 2));
    expect(seededDecoys(names, 'Ben', 'draw-1', 2)).toHaveLength(2);
  });
});
