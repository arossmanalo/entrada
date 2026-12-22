import { ScriptFigure } from './script/ScriptFigure';
import { useStageDesign } from './stageLight';

/** The one number a game scene is about: set on the sun, or standing solid at the wall's edge. */
export function StageFigure({
  figure,
  caption,
  lead,
  word,
  still,
  timer,
}: {
  figure: number;
  /** The small words under the number on the sun. */
  caption: string;
  /** Said before the number by screen readers. */
  lead?: string;
  /** The gold word over the number on the wall. */
  word: string;
  /** Shows the gold word already written. */
  still?: boolean;
  /** Makes it a countdown, described by these words. */
  timer?: string;
}) {
  const scripted = useStageDesign() === 'gold-script';
  const role = timer === undefined ? undefined : 'timer';
  return (
    <>
      <p className={scripted ? 'visually-hidden' : 'sun-face'} role={role} aria-label={timer}>
        {lead ? <span className="visually-hidden">{lead} </span> : null}
        <span className="sun-face__number">{figure}</span>
        <span className="sun-face__caption">{caption}</span>
      </p>
      <ScriptFigure text={`${figure}`} word={word} still={still} />
    </>
  );
}
