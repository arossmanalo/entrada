import { describe, expect, it } from 'vitest';
import { ANIMATION_IDS, decoyNames, resolveAnimation } from './animationChoice';

describe('resolveAnimation', () => {
  it('keeps a fixed choice', () => {
    expect(resolveAnimation('prize-wheel', 'prize-wheel', () => 0.5)).toBe('prize-wheel');
  });

  it('shuffle never repeats the previous animation', () => {
    for (const previous of ANIMATION_IDS) {
      for (const r of [0, 0.25, 0.5, 0.99]) {
        expect(resolveAnimation('shuffle', previous, () => r)).not.toBe(previous);
      }
    }
  });

  it('treats unknown stored values as shuffle', () => {
    // Prizes from before the slot reels were taken out can still be saved with them.
    expect(ANIMATION_IDS).toContain(resolveAnimation('slot-reel', null, () => 0.3));
  });

  it('covers every animation across the random range', () => {
    const seen = new Set(Array.from({ length: 100 }, (_, i) => resolveAnimation('shuffle', null, () => i / 100)));
    expect(seen.size).toBe(ANIMATION_IDS.length);
  });
});

describe('decoyNames', () => {
  it('drops the winner, blanks and duplicates', () => {
    expect(decoyNames(['Ana', 'Ben', 'Ana', ' ', 'Win'], 'Win', 10)).toEqual(['Ana', 'Ben']);
  });

  it('caps the count and handles a pool of one', () => {
    expect(decoyNames(['A', 'B', 'C'], 'X', 2)).toEqual(['A', 'B']);
    expect(decoyNames([], 'X', 5)).toEqual([]);
  });
});
