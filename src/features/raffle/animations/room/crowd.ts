import { at, lerp, range, shuffled, type Random } from './motion';

/** The part of the picture the names fill, in the stage's units. */
const AREA = { width: 10, height: 5.2, middle: 0.86 };
/** No name is shown wider than this, however few there are. */
const WIDEST = 2.5;
/** The gap between two plates, as a share of a plate's width. */
const GAP = 0.07;

export interface Spot {
  x: number;
  y: number;
  /** The plate's width; its height follows from its shape. */
  width: number;
}

/** `count` plates, `shape` times as wide as they are tall, as large as fit on the stage. */
export function fieldOf(count: number, shape: number): Spot[] {
  const tall = 1 / shape + GAP;
  const wide = 1 + GAP;
  const sizeFor = (columns: number) =>
    Math.min(WIDEST, AREA.width / (columns * wide), AREA.height / (Math.ceil(count / columns) * tall));
  const columns = range(count).reduce((best, index) => (sizeFor(index + 1) > sizeFor(best) ? index + 1 : best), 1);
  const rows = Math.ceil(count / columns);
  const width = sizeFor(columns);
  return range(count).map((index) => {
    const row = Math.floor(index / columns);
    const inRow = Math.min(columns, count - row * columns);
    return {
      x: ((index % columns) - (inRow - 1) / 2) * width * wide,
      y: AREA.middle + ((rows - 1) / 2 - row) * width * tall,
      width,
    };
  });
}

export interface Wave {
  leaving: number[];
  /** Who is still there after it, in the order they always stood in. */
  left: number[];
}

/** Each wave takes about this much of the room, so names clear fast and the rest grow. */
const KEPT_EACH_WAVE = 0.52;
const MOST_WAVES = 5;

/** Sends everyone but `staying` away in a few waves, each a like share of who is there. */
export function wavesOf(count: number, staying: ReadonlySet<number>, random: Random): Wave[] {
  const everyone = range(count);
  const leaving = shuffled(everyone.filter((index) => !staying.has(index)), random);
  if (leaving.length === 0) return [];
  const stay = Math.max(1, staying.size);
  const waves = Math.min(MOST_WAVES, Math.ceil(Math.log(stay / count) / Math.log(KEPT_EACH_WAVE)));
  const goneBy = (wave: number) =>
    wave === waves ? leaving.length : Math.round(count - count * (stay / count) ** (wave / waves));
  return range(waves).map((wave) => {
    const gone = new Set(leaving.slice(0, goneBy(wave + 1)));
    return {
      leaving: leaving.slice(goneBy(wave), goneBy(wave + 1)),
      left: everyone.filter((index) => !gone.has(index)),
    };
  });
}

const ARRIVE = 1.25;
const EACH_WAVE = 0.6;
const HAND_OVER = 0.55;
/** The roll call may take no more than this much of a draw, which still has to be one. */
const MOST_OF_DRAW = 0.36;

export interface RollCallTimes {
  /** When each wave goes. */
  waves: number[];
  /** When the names that are left start making way for the draw. */
  handOver: number;
  /** When the draw itself begins. */
  over: number;
  /** How much slower than usual everything goes; under 1 it is quicker. */
  pace: number;
}

/** Fits the roll call to the draw: a longer one gives people longer to find their name. */
export function rollCallTimes(waves: number, seconds: number): RollCallTimes {
  const usual = ARRIVE + waves * EACH_WAVE + HAND_OVER;
  const over = Math.min(seconds * MOST_OF_DRAW, usual * lerp(1, 1.6, Math.min(1, Math.max(0, (seconds - 12) / 30))));
  const pace = over / usual;
  return {
    waves: range(waves).map((wave) => (ARRIVE + wave * EACH_WAVE) * pace),
    handOver: over - HAND_OVER * pace,
    over,
    pace,
  };
}

/**
 * The same names with the ones in `order` changing places among themselves, to stand in that
 * order. Then nobody has to cross the stage to get to where the draw wants them.
 */
export function standInOrder(names: readonly string[], order: readonly string[]): string[] {
  const wanted = new Set(order);
  let next = 0;
  return names.map((name) => (wanted.has(name) ? at(order, next++) : name));
}

/** The winner and as many others as the draw goes on with, at places nobody could guess. */
export function lineUp(winner: string, others: readonly string[], stays: number, random: Random) {
  const names = shuffled([winner, ...others], random);
  const chosen = new Set([winner, ...others.slice(0, Math.max(0, stays - 1))]);
  const staying = new Set(range(names.length).filter((index) => chosen.has(at(names, index))));
  return { names, staying };
}
