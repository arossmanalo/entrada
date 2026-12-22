import { describe, expect, it } from 'vitest';
import { gild, glint } from './gild';

/** One pixel of each of the three grey pictures. */
const pixel = (bright: number, solid: number, shadow: number) =>
  Uint8ClampedArray.from([bright, solid, shadow].flatMap((grey) => [grey, grey, grey, 255]));

describe('gild', () => {
  it('gives solid metal the event’s hue, brighter where the light is', () => {
    const [red = 0, green = 0, blue = 0, alpha] = gild(pixel(120, 255, 0), [1, 0.6, 0.2]);
    expect(red).toBeGreaterThan(green);
    expect(green).toBeGreaterThan(blue);
    expect(alpha).toBe(255);
    const [bright = 0] = gild(pixel(220, 255, 0), [1, 0.6, 0.2]);
    expect(bright).toBeGreaterThan(red);
  });

  it('leaves a black shadow around the metal, and nothing where there is neither', () => {
    expect([...gild(pixel(0, 0, 128), [1, 0.6, 0.2])]).toEqual([0, 0, 0, 128]);
    expect([...gild(pixel(0, 0, 0), [1, 0.6, 0.2])]).toEqual([0, 0, 0, 0]);
  });

  it('lets a passing light touch the metal and never its shadow', () => {
    expect(glint(pixel(200, 255, 0))[3]).toBe(200);
    expect(glint(pixel(200, 0, 255))[3]).toBe(0);
  });
});
