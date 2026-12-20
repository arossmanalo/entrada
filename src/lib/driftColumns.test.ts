import { describe, expect, it } from 'vitest';
import { driftColumns } from './driftColumns';

const ids = (count: number) => Array.from({ length: count }, (_, index) => `p${index}`);

function noRepeatsInARow(column: string[]): boolean {
  return column.every((item, index) => item !== column[(index + 1) % column.length]);
}

describe('driftColumns', () => {
  it('mixes a few photos into every column instead of one photo per column', () => {
    const columns = driftColumns(ids(3), 6, 6, (id) => id);
    expect(columns).toHaveLength(6);
    for (const column of columns) {
      expect(column.length).toBeGreaterThanOrEqual(6);
      expect(new Set(column).size).toBe(3);
      expect(noRepeatsInARow(column)).toBe(true);
    }
    expect(new Set(columns.map((column) => column.join())).size).toBeGreaterThan(1);
  });

  it('deals out a large set so each photo appears once', () => {
    const columns = driftColumns(ids(60), 5, 6, (id) => id);
    expect(columns.flat().sort()).toEqual(ids(60).sort());
  });

  it('handles one photo and none', () => {
    expect(driftColumns(ids(1), 4, 6, (id) => id).every((column) => column.length === 6)).toBe(true);
    expect(driftColumns([], 4, 6, (id: string) => id)).toEqual([[], [], [], []]);
  });
});
