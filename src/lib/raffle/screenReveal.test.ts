import { describe, expect, it } from 'vitest';
import { pendingReveals, seededDecoys } from './screenReveal';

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
