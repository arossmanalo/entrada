import { describe, expect, it } from 'vitest';
import { asSolid, solidLetters } from './solidLetters';

const names = (line: string) => solidLetters(line, 'letter')?.map((letter) => letter.piece?.name ?? null);

describe('solidLetters', () => {
  it('shows each letter from the side it is seen from', () => {
    expect(names('ANA')).toEqual(['letter-left-0041', 'letter-centre-004e', 'letter-right-0041']);
    expect(solidLetters('12', 'digit', 'right')?.map((letter) => letter.piece?.name)).toEqual([
      'digit-right-0031',
      'digit-right-0032',
    ]);
  });

  it('has a picture for everything a Filipino guest list or prize is likely to hold', () => {
    const texts = ['Señora Niña O\'Brien-Cruz Jr.', 'José María & Ángel?', '₱5,000 (2nd prize) + 10%!', '“Tita Baby”'];
    for (const text of texts) {
      expect(solidLetters(asSolid(text), 'letter'), text).not.toBeNull();
    }
    for (const digit of '0123456789:ABCD') expect(solidLetters(digit, 'digit', 'right'), digit).not.toBeNull();
  });

  it('leaves a whole line flat when one letter has no picture', () => {
    expect(solidLetters('MARÍA 李', 'letter')).toBeNull();
  });
});
