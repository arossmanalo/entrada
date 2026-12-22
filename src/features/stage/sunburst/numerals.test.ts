import { describe, expect, it } from 'vitest';
import { standNumerals } from './numerals';

describe('standNumerals', () => {
  it('centres the row, whatever the digits’ widths', () => {
    for (const widths of [[0.4], [0.7, 0.7], [0.4, 0.7, 0.7], [0.7, 0.7, 0.4, 0.7]]) {
      const row = standNumerals(widths);
      const edges = row.digits.flatMap(({ x }, index) => {
        const half = ((widths[index] ?? 0) / 2) * row.size;
        return [x - half, x + half];
      });
      expect(Math.min(...edges)).toBeCloseTo(-row.reach, 5);
      expect(Math.max(...edges)).toBeCloseTo(row.reach, 5);
    }
  });

  it('leaves air between neighbours', () => {
    const { digits, size } = standNumerals([0.7, 0.7]);
    const [first, second] = digits;
    expect((second?.x ?? 0) - (first?.x ?? 0)).toBeGreaterThan(0.7 * size);
  });
});
