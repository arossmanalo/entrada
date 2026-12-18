import { describe, expect, it } from 'vitest';
import { splitTeams } from './teams';

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

const people = Array.from({ length: 23 }, (_, i) => ({ id: `p${i}`, group: i < 9 ? 'Sales' : i < 15 ? 'IT' : null }));

describe('splitTeams', () => {
  it('uses everyone exactly once and keeps sizes within one', () => {
    const teams = splitTeams(people, 4, false, seeded(1));
    expect(teams).toHaveLength(4);
    expect(teams.flat().map((p) => p.id).sort()).toEqual(people.map((p) => p.id).sort());
    const sizes = teams.map((t) => t.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
  });

  it('spreads each group evenly when balancing', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const teams = splitTeams(people, 3, true, seeded(seed));
      for (const group of ['Sales', 'IT']) {
        const counts = teams.map((t) => t.filter((p) => p.group === group).length);
        expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
      }
      const sizes = teams.map((t) => t.length);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    }
  });

  it('handles fewer people than teams and nobody at all', () => {
    expect(splitTeams(people.slice(0, 2), 4, true, seeded(1)).map((t) => t.length).sort()).toEqual([0, 0, 1, 1]);
    expect(splitTeams([], 3, false, seeded(1))).toEqual([[], [], []]);
  });
});
