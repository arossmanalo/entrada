import { useMemo } from 'react';
import { GoldPiece } from './GoldPiece';
import { findPiece } from './pieces';
import './GoldWord.css';

/**
 * A word in gold handwriting, which writes itself as it comes on, in the font size around it.
 * Until its picture is there, or if there is none, the same hand writes it in flat gold.
 */
export function GoldWord({
  text,
  upright = false,
  still = false,
  className,
}: {
  text: string;
  /** Runs the word up the screen. */
  upright?: boolean;
  /** Shows the word already written. */
  still?: boolean;
  className?: string;
}) {
  const piece = useMemo(
    () => findPiece(`${upright ? 'up' : 'word'}-${text.toLowerCase().replaceAll(' ', '-')}`),
    [upright, text],
  );
  const size = piece
    ? { width: `${piece.width}em`, height: `${piece.height}em`, '--tall': piece.height }
    : undefined;
  const kinds = [upright && 'gold-word--upright', still && 'gold-word--still', className];
  return (
    <span className={['gold-word', ...kinds].filter(Boolean).join(' ')} style={size} aria-hidden="true">
      {piece ? <GoldPiece piece={piece} shine className="gold-word__piece" /> : null}
      <span className="gold-word__flat">{text}</span>
    </span>
  );
}
