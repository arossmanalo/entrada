import { at, shuffled } from './motion';
import type { Draw } from './room';

export interface Cast {
  names: string[];
  /** Where the winner stands among the names. */
  winner: number;
  /** Everyone else's places, in the order they leave. */
  leaving: number[];
}

/** Up to `most` different names in a random order, the winner always among them. */
export function castOf({ winner, others, random }: Draw, most: number): Cast {
  const names = shuffled([winner, ...others.slice(0, Math.max(0, most - 1))], random);
  const place = names.indexOf(winner);
  const leaving = shuffled(
    names.map((_, index) => index).filter((index) => index !== place),
    random,
  );
  return { names, winner: place, leaving };
}

/** Exactly `count` names besides the winner's, repeating them when there are too few. */
export function fillers({ winner, others }: Draw, count: number): string[] {
  const source = others.length > 0 ? others : [winner];
  return Array.from({ length: count }, (_, index) => at(source, index % source.length));
}

export interface Exit {
  index: number;
  time: number;
}

/**
 * When each of `leaving` goes, between two times: the first ones in handfuls, the last few one
 * by one with longer and longer waits, which is where the room holds its breath.
 */
export function exitTimes(leaving: readonly number[], start: number, end: number, single = 3): Exit[] {
  const handfuls: number[][] = [];
  const early = leaving.slice(0, Math.max(0, leaving.length - single));
  const late = leaving.slice(early.length);
  let left = [...early];
  while (left.length > 0) {
    const size = Math.max(1, Math.ceil(left.length / 3.4));
    handfuls.push(left.slice(0, size));
    left = left.slice(size);
  }
  const groups = [...handfuls, ...late.map((index) => [index])];
  const weights = groups.map((_, order) => 1 + 1.8 * (order / Math.max(1, groups.length - 1)) ** 2);
  const sum = weights.reduce((all, weight) => all + weight, 0);
  let time = start;
  return groups.flatMap((group, order) => {
    time += (at(weights, order) / sum) * (end - start);
    return group.map((index, place) => ({ index, time: time + place * 0.07 - (group.length - 1) * 0.07 }));
  });
}
