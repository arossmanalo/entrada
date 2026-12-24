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

/** Words that open a surname of more than one, as in Dela Cruz, De Los Santos or San Juan. */
const SURNAME_OPENERS = new Set(
  ['da', 'de', 'del', 'dela', 'delos', 'di', 'la', 'las', 'los', 'san', 'santa', 'santo', 'sta', 'sto', 'van', 'von'],
);
const SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v']);

/** A name's given names and its surname with any suffix. A name of one word has no surname. */
export function splitName(name: string): [given: string, surname: string] {
  const words = name.split(' ').filter(Boolean);
  const plain = words.map((word) => word.toLowerCase().replace(/[.,]/g, ''));
  let from = words.length - 1;
  while (from > 1 && SUFFIXES.has(at(plain, from))) from -= 1;
  while (from > 1 && SURNAME_OPENERS.has(at(plain, from - 1))) from -= 1;
  if (from < 1) return [words.join(' '), ''];
  return [words.slice(0, from).join(' '), words.slice(from).join(' ')];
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
