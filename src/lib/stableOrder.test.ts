import { describe, expect, it } from 'vitest';
import { scatter } from './stableOrder';

const ids = Array.from({ length: 20 }, (_, index) => `photo-${index}`);

describe('scatter', () => {
  it('mixes the order but keeps every item', () => {
    const mixed = scatter(ids, (id) => id);
    expect(mixed).not.toEqual(ids);
    expect([...mixed].sort()).toEqual([...ids].sort());
  });

  it('keeps everyone else in place when an item is added', () => {
    const before = scatter(ids, (id) => id);
    const after = scatter([...ids, 'photo-new'], (id) => id).filter((id) => id !== 'photo-new');
    expect(after).toEqual(before);
  });
});
