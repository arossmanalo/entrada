import { describe, expect, it } from 'vitest';
import { fieldOf, lineUp, rollCallTimes, standInOrder, wavesOf } from './crowd';
import { range, seededRandom } from './motion';

const COUNTS = [1, 2, 13, 17, 60, 180, 300];

describe('fieldOf', () => {
  it('gives every name a place of its own, inside the picture', () => {
    for (const count of COUNTS) {
      const spots = fieldOf(count, 2.4);
      expect(spots).toHaveLength(count);
      expect(new Set(spots.map(({ x, y }) => `${x.toFixed(3)},${y.toFixed(3)}`)).size).toBe(count);
      for (const { x, y, width } of spots) {
        expect(Math.abs(x) + width / 2).toBeLessThanOrEqual(5.01);
        expect(Math.abs(y - 0.86) + width / 2.4 / 2).toBeLessThanOrEqual(2.61);
      }
    }
  });

  it('shows names larger as there are fewer of them', () => {
    const widths = [180, 90, 45, 16].map((count) => fieldOf(count, 2.4)[0]?.width ?? 0);
    expect(widths).toEqual([...widths].sort((a, b) => a - b));
    expect(new Set(widths).size).toBe(widths.length);
  });
});

describe('wavesOf', () => {
  it('sends everyone away once, apart from those who stay', () => {
    for (const count of COUNTS) {
      const staying = new Set(range(Math.min(count, 12)));
      const waves = wavesOf(count, staying, seededRandom(count));
      const gone = waves.flatMap(({ leaving }) => leaving);
      expect(gone.length).toBe(count - staying.size);
      expect(new Set(gone).size).toBe(gone.length);
      expect(gone.some((index) => staying.has(index))).toBe(false);
      expect(waves.every(({ leaving }) => leaving.length > 0)).toBe(true);
      if (waves.length > 0) expect(waves.at(-1)?.left).toEqual([...staying]);
    }
  });
});

describe('rollCallTimes', () => {
  it('leaves most of even the shortest draw to the draw', () => {
    for (const seconds of [8, 12, 30, 60]) {
      for (const waves of [0, 1, 5]) {
        const times = rollCallTimes(waves, seconds);
        expect(times.over).toBeLessThanOrEqual(seconds * 0.36);
        const order = [0, ...times.waves, times.handOver, times.over];
        expect(order).toEqual([...order].sort((a, b) => a - b));
      }
    }
  });
});

describe('standInOrder', () => {
  it('only moves the names it is given, among their own places', () => {
    expect(standInOrder(['A', 'x', 'B', 'y', 'C'], ['C', 'A', 'B'])).toEqual(['C', 'x', 'A', 'y', 'B']);
    expect(standInOrder(['x', 'y'], [])).toEqual(['x', 'y']);
  });
});

describe('lineUp', () => {
  it('has everyone in it, and goes on with the winner and the first of the others', () => {
    const others = range(180).map((index) => `Guest ${index}`);
    const { names, staying } = lineUp('Win', others, 12, seededRandom(3));
    expect([...names].sort()).toEqual(['Win', ...others].sort());
    expect([...staying].map((index) => names[index]).sort()).toEqual(['Win', ...others.slice(0, 11)].sort());
  });

  it('puts the winner anywhere among them', () => {
    const others = range(9).map((index) => `Guest ${index}`);
    const places = new Set(range(200).map((seed) => lineUp('Win', others, 4, seededRandom(seed)).names.indexOf('Win')));
    expect(places.size).toBe(10);
  });
});
