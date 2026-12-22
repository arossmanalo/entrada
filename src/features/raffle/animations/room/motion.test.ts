import { describe, expect, it } from 'vitest';
import {
  REST_SECONDS,
  beats,
  coast,
  easeInOut,
  easeOut,
  seededRandom,
  settled,
  shuffled,
  span,
  stepper,
} from './motion';

describe('beats', () => {
  it('fills the whole time and slows down by the ratio asked for', () => {
    const ends = beats(5, 10, 4);
    expect(ends).toHaveLength(5);
    expect(ends.at(-1)).toBeCloseTo(10);
    const first = ends[0] ?? 0;
    const last = (ends[4] ?? 0) - (ends[3] ?? 0);
    expect(last / first).toBeCloseTo(4);
  });

  it('has nothing to time when there are no beats', () => {
    expect(beats(0, 10, 4)).toEqual([]);
  });
});

describe('stepper', () => {
  it('takes the same steps however uneven the frames are', () => {
    const run = (frames: number[]) => {
      const times: number[] = [];
      const move = stepper(0.1, (time) => times.push(time));
      frames.forEach(move);
      return times;
    };
    expect(run([0.05, 0.31, 0.97, 2])).toEqual(run([2]));
  });
});

describe('easing', () => {
  it('stays between its ends when the time runs past them', () => {
    for (const ease of [easeOut, easeInOut]) {
      expect(ease(-1)).toBeCloseTo(0);
      expect(ease(2)).toBeCloseTo(1);
    }
    expect(span(5, 1, 3)).toBe(1);
    expect(span(2, 2, 2)).toBe(1);
  });
});

describe('shuffled', () => {
  it('keeps every item and repeats for the same seed', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f'];
    const once = shuffled(items, seededRandom(3));
    expect([...once].sort()).toEqual(items);
    expect(shuffled(items, seededRandom(3))).toEqual(once);
  });
});

describe('coast', () => {
  it('runs from nothing to the end without ever going back or jumping', () => {
    const { share } = coast(20, 8, 3);
    expect(share(0)).toBe(0);
    expect(share(20)).toBeCloseTo(1);
    let last = 0;
    for (let time = 0.05; time <= 20; time += 0.05) {
      expect(share(time)).toBeGreaterThanOrEqual(last);
      expect(share(time) - last).toBeLessThan(0.006);
      last = share(time);
    }
  });

  it('nearly stops now and then in a long run, but not in a short one', () => {
    const speeds = (length: number) => {
      const { atSpeed, share } = coast(length, 8, 3);
      const seconds = Array.from({ length: length - 10 }, (_, index) => index + 1);
      return seconds.map((time) => atSpeed * (share(time + 0.5) - share(time - 0.5)));
    };
    expect(Math.min(...speeds(60))).toBeLessThan(0.3);
    expect(Math.max(...speeds(60))).toBeGreaterThan(0.95);
    expect(Math.min(...speeds(16))).toBeGreaterThan(0.6);
  });

  it('slows down over the same last stretch however long the run is', () => {
    const wayLeft = (length: number) => {
      const { atSpeed, share } = coast(length, 8, 3);
      return atSpeed * (1 - share(length - 5));
    };
    expect(wayLeft(57)).toBeCloseTo(wayLeft(12));
  });
});

describe('settled', () => {
  it('keeps time until the end, then slows to a stop without a jump', () => {
    expect(settled(4, 12)).toBe(4);
    expect(settled(12.01, 12)).toBeCloseTo(12.01, 4);
    const nearRest = 12 + REST_SECONDS - 0.01;
    expect(settled(nearRest + 0.01, 12) - settled(nearRest, 12)).toBeLessThan(0.001);
    expect(settled(500, 12)).toBe(settled(12 + REST_SECONDS, 12));
  });
});
