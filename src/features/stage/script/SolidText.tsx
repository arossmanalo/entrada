import type { CSSProperties } from 'react';
import { linesForBox } from '../../../lib/fitLines';
import { FitBox } from '../FitText';
import { GoldPiece } from './GoldPiece';
import { usePieces } from './pieces';
import { asSolid, solidLetters, type SolidKind, type SolidLetter, type Stand } from './solidLetters';
import './SolidText.css';

/** How far below the top of its line each face stands its letters, in ems. */
const ASCENT: Record<SolidKind, number> = { digit: 1.035, gold: 1.035, letter: 0.9 };
/** Spaced capitals are this much wider than the lettering `linesForBox` counts on. */
const WIDER: Record<SolidKind, number> = { digit: 1, gold: 1, letter: 1.4 };
/** Letters land one after another, but a long name must not keep the room waiting. */
const STEP_MS = 45;
const LONGEST_MS = 500;

type GlyphStyle = CSSProperties & Record<`--${string}`, string | number>;

function Glyph({ letter, kind, order }: { letter: SolidLetter; kind: SolidKind; order: number }) {
  const { character, piece } = letter;
  if (!piece) return character;
  const style: GlyphStyle = {
    left: `${piece.left}em`,
    top: `${ASCENT[kind] + piece.top}em`,
    width: `${piece.width}em`,
    height: `${piece.height}em`,
    '--order': `${Math.min(order * STEP_MS, LONGEST_MS)}ms`,
  };
  return (
    <span className="solid__glyph">
      {character}
      {kind === 'gold' ? (
        <GoldPiece piece={piece} style={style} />
      ) : (
        <img src={piece.url} alt="" style={style} decoding="sync" draggable={false} />
      )}
    </span>
  );
}

/**
 * Lines of solid white letters, in the font size around them. The text itself is there underneath,
 * so spacing, copying and screen readers work as usual; it is what shows until the pictures of the
 * letters have loaded, and for names in letters there are no pictures of.
 */
export function SolidLines({
  lines,
  kind,
  stand,
}: {
  lines: readonly string[];
  kind: SolidKind;
  /** For words at one side of the screen; otherwise they are seen from their own middle. */
  stand?: Stand;
}) {
  const letters = lines.map((line) => solidLetters(line, kind, stand) ?? []);
  const complete = letters.every((line) => line.length > 0);
  const pieces = complete ? letters.flat().flatMap((letter) => letter.piece ?? []) : null;
  const ready = usePieces(pieces);

  return (
    <>
      {lines.map((line, row) => (
        <span key={row} className="fit__line" data-solid={ready ? '' : undefined}>
          {ready
            ? letters[row]?.map((letter, index) => (
                <Glyph key={`${index}-${letter.character}`} letter={letter} kind={kind} order={index} />
              ))
            : line}
          {row < lines.length - 1 ? ' ' : null}
        </span>
      ))}
    </>
  );
}

/** Words in solid letters, as large as their box allows. */
export function SolidText({
  text,
  kind = 'letter',
  aspect,
  maxLines = 2,
  className,
}: {
  text: string;
  kind?: SolidKind;
  /** About how many times wider than tall the box is; picks the line breaks. */
  aspect: number;
  maxLines?: number;
  className?: string;
}) {
  return (
    <FitBox className={['fit solid', `solid--${kind}`, className].filter(Boolean).join(' ')}>
      <SolidLines lines={linesForBox(asSolid(text), aspect / WIDER[kind], maxLines)} kind={kind} />
    </FitBox>
  );
}
