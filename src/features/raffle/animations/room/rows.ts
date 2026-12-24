import { balanceLines } from '../../../../lib/fitLines';
import { range } from './motion';

/** The text on as few rows of at most `most` letters as it takes, broken inside a word only if it must be. */
export function wrapRows(text: string, most: number): string[] {
  const rows: string[] = [];
  let row = '';
  for (const word of text.split(' ').filter(Boolean)) {
    const longer = row ? `${row} ${word}` : word;
    if (longer.length <= most) {
      row = longer;
      continue;
    }
    if (row) rows.push(row);
    row = word;
    while (row.length > most) {
      rows.push(row.slice(0, most));
      row = row.slice(most);
    }
  }
  return row ? [...rows, row] : rows;
}

export interface Board {
  columns: number;
  rows: number;
}

const FEWEST = { columns: 13, rows: 2 };
const MOST_COLUMNS = 24;

/**
 * One board that every one of `names` fits on, as large as `sizeOf` can show it. It must be asked
 * for with everyone in the draw: a board made for the winner alone would say how long the name is.
 */
export function boardFor(names: readonly string[], sizeOf: (board: Board) => number): Board {
  const longestWord = Math.max(0, ...names.flatMap((name) => name.split(' ').map((word) => word.length)));
  const narrowest = Math.min(MOST_COLUMNS, Math.max(FEWEST.columns, longestWord));
  const boards = range(MOST_COLUMNS - narrowest + 1).map((more) => {
    const columns = narrowest + more;
    return { columns, rows: Math.max(FEWEST.rows, ...names.map((name) => wrapRows(name, columns).length)) };
  });
  return boards.reduce((best, board) => (sizeOf(board) > sizeOf(best) ? board : best));
}

/** The name on the board: a text for each of its rows, with the empty ones shared above and below. */
export function rowsOn({ columns, rows }: Board, name: string): string[] {
  const spreads = range(rows)
    .map((index) => balanceLines(name, index + 1))
    .filter((lines, index) => lines.length === index + 1 && lines.every((line) => line.length <= columns));
  const lines = spreads.find((spread) => (rows - spread.length) % 2 === 0) ?? spreads[0] ?? wrapRows(name, columns);
  const above = Math.floor((rows - lines.length) / 2);
  return range(rows).map((row) => lines[row - above] ?? '');
}
