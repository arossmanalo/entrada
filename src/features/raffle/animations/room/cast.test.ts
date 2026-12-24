import { describe, expect, it } from 'vitest';
import { castOf, exitTimes, fillers, splitName } from './cast';
import { seededRandom } from './motion';

const draw = (others: string[]) => ({ winner: 'Win', others, seconds: 12, random: seededRandom(1) });

describe('castOf', () => {
  it('always has the winner, however few places there are', () => {
    const cast = castOf(draw(['A', 'B', 'C', 'D']), 3);
    expect(cast.names).toHaveLength(3);
    expect(cast.names[cast.winner]).toBe('Win');
    expect(cast.leaving).toHaveLength(2);
    expect(cast.leaving).not.toContain(cast.winner);
  });

  it('manages with nobody else in the draw', () => {
    expect(castOf(draw([]), 10)).toEqual({ names: ['Win'], winner: 0, leaving: [] });
  });
});

describe('fillers', () => {
  it('repeats names to reach the count', () => {
    expect(fillers(draw(['A', 'B']), 5)).toEqual(['A', 'B', 'A', 'B', 'A']);
    expect(fillers(draw([]), 2)).toEqual(['Win', 'Win']);
  });
});

describe('splitName', () => {
  it.each([
    ['Liza Pascual', 'Liza', 'Pascual'],
    ['Aryl Ross Manalo', 'Aryl Ross', 'Manalo'],
    ['Maria Cristina Reyes Santos', 'Maria Cristina Reyes', 'Santos'],
    ['Juan dela Cruz', 'Juan', 'dela Cruz'],
    ['Ana Marie De Los Santos', 'Ana Marie', 'De Los Santos'],
    ['Jose Sta. Maria Jr.', 'Jose', 'Sta. Maria Jr.'],
    ['Santa Reyes', 'Santa', 'Reyes'],
    ['  Ben   Cruz ', 'Ben', 'Cruz'],
    ['Cherry', 'Cherry', ''],
  ])('splits %s', (name, given, surname) => {
    expect(splitName(name)).toEqual([given, surname]);
  });
});

describe('exitTimes', () => {
  it('sends everyone out once, within the time, the last few one by one', () => {
    const leaving = Array.from({ length: 14 }, (_, index) => index);
    const exits = exitTimes(leaving, 1, 10);
    expect(exits.map((exit) => exit.index).sort((a, b) => a - b)).toEqual(leaving);
    expect(exits.at(-1)?.time).toBeCloseTo(10);
    expect(Math.min(...exits.map((exit) => exit.time))).toBeGreaterThan(1);
    const [third, second, last] = exits.slice(-3).map((exit) => exit.time);
    expect((last ?? 0) - (second ?? 0)).toBeGreaterThan((second ?? 0) - (third ?? 0));
  });

  it('has nobody to send out when the winner is alone', () => {
    expect(exitTimes([], 1, 10)).toEqual([]);
  });
});
