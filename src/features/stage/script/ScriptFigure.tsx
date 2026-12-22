import { useStageDesign } from '../stageLight';
import { GoldWord } from './GoldWord';
import { SolidLines } from './SolidText';
import './ScriptFigure.css';

/**
 * A number, or the letter of a right answer, too large for the screen at its right edge, with a
 * gold word running up it that says what it counts. Decoration: the scene says it in words too.
 * Only the Gold script design has one.
 */
export function ScriptFigure({
  text,
  word,
  note,
  still = false,
}: {
  text: string;
  word: string;
  /** A letter or two in gold under the figure. */
  note?: string;
  /** Shows the word already written, for a figure that changes while the word stays. */
  still?: boolean;
}) {
  if (useStageDesign() !== 'gold-script') return null;
  return (
    <div className="giant" data-length={Math.min(text.length, 4)} data-word={word} aria-hidden="true">
      <span className="solid solid--digit giant__figure">
        <SolidLines lines={[text]} kind="digit" stand="right" />
      </span>
      {note ? <span className="giant__note">{note}</span> : null}
      <GoldWord key={word} text={word} upright still={still} className="giant__word" />
    </div>
  );
}
