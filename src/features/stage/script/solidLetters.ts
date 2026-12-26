import { findPiece, type Piece } from './pieces';

/**
 * Giant numbers and the quiz's A to D, an event's number in gold, or the letters of names. Each
 * has its own pictures.
 */
export type SolidKind = 'digit' | 'gold' | 'letter';

/** Where a letter stands on the screen decides which of its sides can be seen. */
export type Stand = 'left' | 'centre' | 'right';

/** The middle this much of a line, either way, is seen straight on. */
const STRAIGHT_ON = 0.12;

function standAt(index: number, count: number): Stand {
  const place = count === 1 ? 0 : index / (count - 1) - 0.5;
  if (Math.abs(place) <= STRAIGHT_ON) return 'centre';
  return place < 0 ? 'left' : 'right';
}

function pieceFor(character: string, kind: SolidKind, stand: Stand): Piece | null {
  const code = (character.codePointAt(0) ?? 0).toString(16).padStart(4, '0');
  return findPiece(`${kind}-${stand}-${code}`);
}

export interface SolidLetter {
  character: string;
  /** Null for a space. */
  piece: Piece | null;
}

/** How words are written when they are solid: in capitals, with the marks there are pictures for. */
export function asSolid(text: string): string {
  return text.toLocaleUpperCase('en-PH').replaceAll("'", '’').replaceAll('‘', '’').replaceAll('–', '-');
}

/**
 * The picture of every letter in a line, as seen from the middle of it, or all from one side.
 * Null when one is missing, as for scripts other than Latin: the whole line then stays flat.
 */
export function solidLetters(line: string, kind: SolidKind, stand?: Stand): SolidLetter[] | null {
  const characters = [...line];
  const letters: SolidLetter[] = [];
  for (const [index, character] of characters.entries()) {
    const space = character.trim() === '';
    const piece = space ? null : pieceFor(character, kind, stand ?? standAt(index, characters.length));
    if (!space && piece === null) return null;
    letters.push({ character, piece });
  }
  return letters;
}
