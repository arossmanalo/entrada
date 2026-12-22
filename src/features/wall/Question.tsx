import { FitText } from '../stage/FitText';

/** A question at the top beside the sun, as large as it goes. Keyed by its text to arrive anew. */
export function Question({
  text,
  aspect = 4.4,
  maxLines = 3,
}: {
  text: string;
  /** For a scene that gives the question a taller box than usual. */
  aspect?: number;
  maxLines?: number;
}) {
  return (
    <h2 className="scene__question">
      <FitText key={text} className="arrive" text={text} aspect={aspect} maxLines={maxLines} align="start" />
    </h2>
  );
}
