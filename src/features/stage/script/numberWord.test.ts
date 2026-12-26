import { describe, expect, it } from 'vitest';
import { numberWord } from './numberWord';
import { findPiece } from './pieces';
import { solidLetters } from './solidLetters';

describe('numberWord', () => {
  it('has a picture for every number it can write', () => {
    for (const digits of ['1', '7', '18', '30', '40', '50', '60', '70', '80', '90']) {
      expect(findPiece(`up-${numberWord(digits)}`), digits).not.toBeNull();
    }
  });

  it('has every digit in gold', () => {
    expect(solidLetters('0123456789', 'gold', 'left')).not.toBeNull();
  });

  it('has solid letters for the ending of every number', () => {
    for (const ending of ['st', 'nd', 'rd', 'th']) expect(solidLetters(ending, 'digit', 'right'), ending).not.toBeNull();
  });

  it('lets other numbers stand alone', () => {
    expect(numberWord('25')).toBeNull();
    expect(numberWord('2026')).toBeNull();
  });
});
