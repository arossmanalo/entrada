import { describe, expect, it } from 'vitest';
import { bingoLabel, hasBingoLine } from './bingo';

// prettier-ignore
const card = [
  1, 16, 31, 46, 61,
  2, 17, 32, 47, 62,
  3, 18, 0, 48, 63,
  4, 19, 33, 49, 64,
  5, 20, 34, 50, 65,
];

describe('bingo', () => {
  it('labels numbers with their column letter', () => {
    expect([1, 15, 16, 45, 46, 75].map(bingoLabel)).toEqual(['B 1', 'B 15', 'I 16', 'N 45', 'G 46', 'O 75']);
  });

  it('finds rows, columns and both diagonals, counting the free centre', () => {
    expect(hasBingoLine(card, new Set([1, 16, 31, 46, 61]))).toBe(true);
    expect(hasBingoLine(card, new Set([31, 32, 33, 34]))).toBe(true);
    expect(hasBingoLine(card, new Set([1, 17, 49, 65]))).toBe(true);
    expect(hasBingoLine(card, new Set([61, 47, 19, 5]))).toBe(true);
  });

  it('needs every cell of the line', () => {
    expect(hasBingoLine(card, new Set([1, 16, 31, 46]))).toBe(false);
    expect(hasBingoLine(card, new Set())).toBe(false);
    expect(hasBingoLine(card.slice(0, 24), new Set([1, 16, 31, 46, 61]))).toBe(false);
  });
});
