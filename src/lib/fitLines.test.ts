import { describe, expect, it } from 'vitest';
import { balanceLines, linesForBox } from './fitLines';

describe('balanceLines', () => {
  it('splits into lines of about equal length', () => {
    expect(balanceLines('What should Rosalie sing first tonight?', 2)).toEqual(['What should Rosalie', 'sing first tonight?']);
  });

  it('keeps every word in order', () => {
    const text = 'Which of these places did Rosalie visit first when she moved to Manila';
    for (const count of [1, 2, 3, 4]) expect(balanceLines(text, count).join(' ')).toBe(text);
  });

  it('never makes more lines than there are words', () => {
    expect(balanceLines('Maria', 3)).toEqual(['Maria']);
    expect(balanceLines('  ', 3)).toEqual([]);
  });
});

describe('linesForBox', () => {
  it('keeps a short name on one line in a wide box', () => {
    expect(linesForBox('Rice cooker', 4, 3)).toEqual(['Rice cooker']);
  });

  it('stacks a long name when that sets it larger', () => {
    expect(linesForBox('Angelica Marie Bautista', 2, 3)).toEqual(['Angelica', 'Marie', 'Bautista']);
  });

  it('stays within the line limit', () => {
    expect(linesForBox('one two three four five six seven eight', 0.5, 2)).toHaveLength(2);
  });
});
