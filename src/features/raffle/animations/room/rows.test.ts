import { describe, expect, it } from 'vitest';
import { boardFor, rowsOn, wrapRows, type Board } from './rows';

const area = ({ columns, rows }: Board) => Math.min(9 / columns, 4 / rows);
const LONG = 'MARIA CRISTINA ANGELICA DELA CRUZ-VILLANUEVA';

describe('wrapRows', () => {
  it('breaks at spaces, and inside a word only when it is too long for a row', () => {
    expect(wrapRows('ARYL ROSS MANALO', 13)).toEqual(['ARYL ROSS', 'MANALO']);
    expect(wrapRows('ANA ABCDEFGH', 5)).toEqual(['ANA', 'ABCDE', 'FGH']);
    expect(wrapRows('', 5)).toEqual([]);
  });
});

describe('boardFor', () => {
  it('is the same whoever of the room wins', () => {
    const room = ['CHERRY', 'LIZA PASCUAL', 'ARYL ROSS MANALO', LONG];
    const boards = room.map((winner) => boardFor([winner, ...room.filter((name) => name !== winner)], area));
    for (const board of boards) expect(board).toEqual(boards[0]);
  });

  it('has two rows even when every name fits on one', () => {
    expect(boardFor(['CHERRY', 'LIZA PASCUAL'], area)).toEqual({ columns: 13, rows: 2 });
  });
});

describe('rowsOn', () => {
  it('spreads a name over the board', () => {
    expect(rowsOn({ columns: 13, rows: 2 }, 'LIZA PASCUAL')).toEqual(['LIZA', 'PASCUAL']);
    expect(rowsOn({ columns: 13, rows: 2 }, 'ARYL ROSS MANALO')).toEqual(['ARYL ROSS', 'MANALO']);
    expect(rowsOn({ columns: 16, rows: 3 }, 'LIZA PASCUAL')).toEqual(['', 'LIZA PASCUAL', '']);
    expect(rowsOn({ columns: 13, rows: 2 }, 'CHERRY')).toEqual(['CHERRY', '']);
  });

  it('keeps every letter of the longest name on its board', () => {
    for (const name of [LONG, 'A'.repeat(120), 'LO '.repeat(40).trim()]) {
      const board = boardFor([name], area);
      const rows = rowsOn(board, name);
      expect(rows).toHaveLength(board.rows);
      expect(rows.join('').replaceAll(' ', '')).toBe(name.replaceAll(' ', ''));
      for (const row of rows) expect(row.length).toBeLessThanOrEqual(board.columns);
    }
  });
});
