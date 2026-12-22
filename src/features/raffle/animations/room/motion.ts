/** Movement worked out from the time, so a draw looks the same however fast the laptop is. */

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function lerp(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}

/** How far `time` has got from `start` to `end`, 0 to 1. */
export function span(time: number, start: number, end: number): number {
  return end <= start ? Number(time >= end) : clamp01((time - start) / (end - start));
}

export function smooth(share: number): number {
  const t = clamp01(share);
  return t * t * (3 - 2 * t);
}

export function easeIn(share: number, power = 3): number {
  return clamp01(share) ** power;
}

/** Fast, then a crawl: the higher the power, the longer the crawl. */
export function easeOut(share: number, power = 3): number {
  return 1 - (1 - clamp01(share)) ** power;
}

export function easeInOut(share: number, power = 3): number {
  const t = clamp01(share);
  return t < 0.5 ? 0.5 * (2 * t) ** power : 1 - 0.5 * (2 - 2 * t) ** power;
}

/** Arrives a little past the end and settles back. */
export function overshoot(share: number, amount = 1.4): number {
  const t = clamp01(share) - 1;
  return 1 + (amount + 1) * t ** 3 + amount * t ** 2;
}

const GETTING_GOING = 0.7;
/** About how often a long run nearly stops, in seconds, and how much of its speed it loses. */
const LULL_EVERY = 12;
const LULL = 0.88;

export interface Coast {
  /** How long the same distance would take at full speed. */
  atSpeed: number;
  /** The share of the way covered after this many seconds, 0 to 1. */
  share: (time: number) => number;
}

/**
 * Gets going, runs at full speed, then slows to a crawl and stops over the last `slowing`
 * seconds. A long run nearly stops and picks up again on the way, so the room keeps guessing.
 */
export function coast(length: number, slowing: number, power: number): Coast {
  const cruise = length - slowing;
  const lulls = Math.floor(cruise / LULL_EVERY);
  // The distance lost to lulls by `time`: the speed dips by a squared cosine wave, added up.
  const lost = (time: number) => {
    if (lulls === 0) return 0;
    const turn = (2 * Math.PI * lulls) / cruise;
    const wave = Math.sin(2 * turn * time) / 16 - Math.sin(turn * time) / 2;
    return LULL * ((3 / 8) * time + wave / turn);
  };
  const run = (time: number) =>
    (time < GETTING_GOING ? time ** 2 / (2 * GETTING_GOING) : time - GETTING_GOING / 2) - lost(time);
  const atSpeed = run(cruise) + slowing / power;
  return {
    atSpeed,
    share: (time) => {
      const covered =
        time < cruise
          ? run(Math.max(0, time))
          : run(cruise) + (slowing / power) * easeOut((time - cruise) / slowing, power);
      return covered / atSpeed;
    },
  };
}

export type Random = () => number;

/** The same numbers in the same order for the same seed. */
export function seededRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** The item at `index`; asking past the end is a mistake in the draw, so it says so. */
export function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new RangeError(`Nothing at ${index} of ${items.length}`);
  return item;
}

export function shuffled<T>(items: readonly T[], random: Random): T[] {
  return items
    .map((item) => ({ item, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);
}

/** The first `count` whole numbers. */
export function range(count: number): number[] {
  return Array.from({ length: Math.max(0, count) }, (_, index) => index);
}

/** Runs a simulation in equal small steps up to the time asked for. */
export function stepper(stepSeconds: number, step: (time: number) => void): (time: number) => void {
  let done = 0;
  return (time) => {
    while (done * stepSeconds < time) {
      step(done * stepSeconds);
      done += 1;
    }
  };
}

/**
 * Splits `total` seconds into beats whose lengths change evenly from the first to the last,
 * and returns when each one ends. `ratio` is how many times longer the last is than the first.
 */
export function beats(count: number, total: number, ratio: number): number[] {
  const weights = range(count).map((index) => lerp(1, ratio, count < 2 ? 1 : index / (count - 1)));
  const sum = weights.reduce((all, weight) => all + weight, 0);
  let end = 0;
  return weights.map((weight) => (end += (weight / sum) * total));
}

/** How long a draw's last picture takes to come to rest after the draw has ended. */
export const REST_SECONDS = 12;

/** A clock that keeps time until `end`, then runs down to a stop over REST_SECONDS. */
export function settled(time: number, end: number): number {
  const share = span(time, end, end + REST_SECONDS);
  return Math.min(time, end) + REST_SECONDS * (share - share ** 2 / 2);
}
