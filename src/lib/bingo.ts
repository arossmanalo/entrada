export const BINGO_LETTERS = ['B', 'I', 'N', 'G', 'O'] as const;

/** 1 → "B 1", 75 → "O 75". */
export function bingoLabel(n: number): string {
  const letter = BINGO_LETTERS[Math.min(4, Math.max(0, Math.floor((n - 1) / 15)))];
  return `${letter} ${n}`;
}

/**
 * A full row, column or diagonal on a 25-cell card (0 is the free centre). Mirrors
 * bingo_has_line in the database, which is what decides a claim.
 */
export function hasBingoLine(card: readonly number[], called: ReadonlySet<number>): boolean {
  if (card.length !== 25) return false;
  const covered = (row: number, col: number) => {
    const n = card[row * 5 + col];
    return n === 0 || (n !== undefined && called.has(n));
  };
  const indexes = [0, 1, 2, 3, 4];
  for (const i of indexes) {
    if (indexes.every((j) => covered(i, j))) return true;
    if (indexes.every((j) => covered(j, i))) return true;
  }
  return indexes.every((i) => covered(i, i)) || indexes.every((i) => covered(i, 4 - i));
}
