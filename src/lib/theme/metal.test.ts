import { describe, expect, it } from 'vitest';
import { champagne, metalFor, metalPair, metalShade } from './metal';

describe('metalFor', () => {
  it('polishes a dark and a light shade of one hue to the same metal', () => {
    const [darkR, darkG, darkB] = metalFor('#800000');
    const [lightR, lightG, lightB] = metalFor('#ff0000');
    expect([darkR, darkG, darkB]).toEqual([lightR, lightG, lightB]);
    expect(lightR).toBeGreaterThan(lightG);
  });

  it('makes silver of black, grey and white', () => {
    for (const colour of ['#000000', '#7f7f7f', '#ffffff']) {
      for (const channel of metalFor(colour)) expect(channel, colour).toBeCloseTo(1, 5);
    }
  });

  it('refuses what is not a colour', () => {
    expect(() => metalFor('gold')).toThrow('gold');
  });
});

describe('metalShade', () => {
  it('pales towards white below 1 and deepens above it', () => {
    expect(metalShade([1, 0.5, 0.25], 0)).toBe('#ffffff');
    expect(metalShade([1, 0.5, 0.25], 1)).toBe('#ffbc89');
    expect(metalShade([1, 0.5, 0.25], 2)).toBe('#ff8947');
    expect(metalShade([1, 1, 1], 1, 0)).toBe('#000000');
  });
});

describe('metalPair', () => {
  it('keeps two shades of a gold apart', () => {
    const gold = champagne(metalFor('#a8812e'));
    const { deep, pale } = metalPair(gold);
    for (const channel of [0, 1, 2] as const) expect(deep[channel]).toBeLessThan(pale[channel] / 2);
  });
});

describe('champagne', () => {
  it('brings up only the colour a gold lacks', () => {
    const gold = metalFor('#a8812e');
    const soft = champagne(gold);
    expect(soft.slice(0, 2)).toEqual(gold.slice(0, 2));
    expect(soft[2]).toBeGreaterThan(gold[2]);
  });

  it('leaves silver as it is', () => {
    expect(champagne(metalFor('#000000'))).toEqual([1, 1, 1]);
  });
});
