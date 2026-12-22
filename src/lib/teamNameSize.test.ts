import { describe, expect, it } from 'vitest';
import { teamNameSize } from './teamNameSize';

const team = (size: number, name = 'Juan Dela Cruz') => Array.from({ length: size }, () => name);

describe('teamNameSize', () => {
  it('sets a small split as large as it goes', () => {
    expect(teamNameSize([team(3), team(3)], 2)).toBe(3);
  });

  it('gets smaller as teams grow', () => {
    const four = (size: number) => teamNameSize([team(size), team(size), team(size), team(size)], 4);
    expect(four(12)).toBeLessThan(four(5));
  });

  it('allows for a second row of teams', () => {
    const eight = Array.from({ length: 8 }, () => team(5));
    expect(teamNameSize(eight, 4)).toBeLessThan(teamNameSize(eight.slice(0, 4), 4));
  });

  it('stops at a legible size, and copes with no one', () => {
    expect(teamNameSize([team(200)], 1)).toBe(0.9);
    expect(teamNameSize([], 1)).toBe(3);
  });
});
