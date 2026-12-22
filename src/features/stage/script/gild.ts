import type { LinearRgb } from '../../../lib/theme/metal';

/** Where it mirrors light the gold is paler than the metal itself, and in its darker parts deeper. */
const PALE = 0.62;
const DEEP = 1.15;
/** The room's own light, so the metal's far edges turn brown rather than black. */
const ROOM = 0.06;
/** The brightest light in the pictures, which they store as white. */
const BRIGHTEST = 4;

/** Rolls highlights off gently instead of cutting them at white. */
function shoulder(light: number): number {
  return light < 0.6 ? light : 0.6 + 0.4 * (1 - Math.exp(-(light - 0.6) / 0.4));
}

function toSrgb(light: number): number {
  return light <= 0.0031308 ? 12.92 * light : 1.055 * light ** (1 / 2.4) - 0.055;
}

/** Where a passing light catches the metal: strongest on its bright ridges, nowhere off it. */
export function glint(grey: Uint8ClampedArray): Uint8ClampedArray<ArrayBuffer> {
  const plane = grey.length / 3;
  const out = new Uint8ClampedArray(plane);
  for (let at = 0; at < plane; at += 4) {
    out[at + 3] = ((grey[at] ?? 0) * (grey[at + plane] ?? 0)) / 255;
  }
  return out;
}

/**
 * Colours a gold piece in the event's own metal. The picture holds three grey ones, one above the
 * other: how bright the metal is, how solid, and how dark its shadow. Returns pixels to paint.
 */
export function gild(grey: Uint8ClampedArray, metal: LinearRgb): Uint8ClampedArray<ArrayBuffer> {
  const plane = grey.length / 3;
  // Only 256 brightnesses exist, so each colour is worked out once.
  const shades = metal.map((channel) =>
    Uint8ClampedArray.from({ length: 256 }, (_, level) => {
      const bright = level / 255;
      const light = ROOM + bright ** 2 * BRIGHTEST;
      return toSrgb(shoulder(light * channel ** (DEEP + (PALE - DEEP) * bright))) * 255;
    }),
  );
  const out = new Uint8ClampedArray(plane);
  for (let at = 0; at < plane; at += 4) {
    const level = grey[at] ?? 0;
    const cover = (grey[at + plane] ?? 0) / 255;
    const shade = (grey[at + plane * 2] ?? 0) / 255;
    const alpha = cover + (1 - cover) * shade;
    if (alpha === 0) continue;
    // The shadow around the metal is black, so the colour thins out with the metal's edge.
    shades.forEach((colours, channel) => (out[at + channel] = ((colours[level] ?? 0) * cover) / alpha));
    out[at + 3] = alpha * 255;
  }
  return out;
}
