import { describe, expect, it } from 'vitest';
import { numberWord } from './numberWord';
import { findPiece } from './pieces';

describe('numberWord', () => {
  it('has a picture for every number it can write', () => {
    for (const digits of ['1', '7', '18', '30', '40', '50', '60', '70', '80', '90']) {
      expect(findPiece(`up-${numberWord(digits)}`), digits).not.toBeNull();
    }
  });

  it('lets other numbers stand alone', () => {
    expect(numberWord('25')).toBeNull();
    expect(numberWord('2026')).toBeNull();
  });
});
