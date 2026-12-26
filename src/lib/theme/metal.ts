import { linearize, parseHex, toHex } from './color';

/** A colour in linear light, 0 to 1 per channel, as the sunburst's shaders use it. */
export type LinearRgb = readonly [number, number, number];

function fromLinear(value: number): number {
  return 255 * (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);
}

/** The deep shade has this much more colour, and gives back this share of the light. */
const DEEP = 1.75;
const DEEP_LIGHT = 0.3;
/** The pale shade keeps only this much of the colour. */
const PALE = 0.72;

/** A little white in the metal, so even a pure hue catches the light. */
const SHEEN = 0.2;

/**
 * The event's main colour as a polished metal: its hue at full strength, however dark it was
 * picked. Greys and black, which have no hue, come out as silver.
 */
export function metalFor(colour: string): LinearRgb {
  const rgb = parseHex(colour);
  if (!rgb) throw new Error(`Not a hex colour: "${colour}"`);
  const linear = [linearize(rgb.r), linearize(rgb.g), linearize(rgb.b)] as const;
  const strongest = Math.max(...linear);
  if (strongest === 0) return [1, 1, 1];
  const polish = (value: number) => (value / strongest) * (1 - SHEEN) + SHEEN;
  return [polish(linear[0]), polish(linear[1]), polish(linear[2])];
}

/**
 * A shade of the metal as a hex colour. Raising it to a power deepens it (above 1) or pales it
 * (below 1) the way repeated reflections do, which is also how the shaders tint their light.
 */
export function metalShade(metal: LinearRgb, power: number, strength = 1): string {
  const channel = (value: number) => fromLinear(value ** power * strength);
  return toHex({ r: channel(metal[0]), g: channel(metal[1]), b: channel(metal[2]) });
}

/** Two shades of one metal, far enough apart that one can be read on top of the other. */
export function metalPair([red, green, blue]: LinearRgb): { deep: LinearRgb; pale: LinearRgb } {
  const deepen = (value: number) => value ** DEEP * DEEP_LIGHT;
  return {
    deep: [deepen(red), deepen(green), deepen(blue)],
    pale: [red ** PALE, green ** PALE, blue ** PALE],
  };
}

/** How much of its missing colour champagne metal gets back; 1 would leave it as it was. */
const CHAMPAGNE = 0.87;

/** The metal softened as champagne gold is from yellow gold: the colour it lacks most comes up. */
export function champagne(metal: LinearRgb): LinearRgb {
  const least = Math.min(...metal);
  const soften = (value: number) => (value === least ? value ** CHAMPAGNE : value);
  return [soften(metal[0]), soften(metal[1]), soften(metal[2])];
}
