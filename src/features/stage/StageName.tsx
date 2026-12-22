import { FitText } from './FitText';
import { SolidText } from './script/SolidText';
import { useStageDesign } from './stageLight';

interface Props {
  text: string;
  /** About how many times wider than tall the box is; picks the line breaks. */
  aspect: number;
  maxLines?: number;
  /** For a clock, which the wall sets in its large numerals. */
  numerals?: boolean;
  className?: string;
}

/**
 * A name or a few words that take the stage: the set's own lettering in front of the sunburst,
 * solid white letters standing off the charcoal wall.
 */
export function StageName({ numerals = false, ...props }: Props) {
  if (useStageDesign() !== 'gold-script') return <FitText {...props} />;
  return <SolidText {...props} kind={numerals ? 'digit' : 'letter'} />;
}
