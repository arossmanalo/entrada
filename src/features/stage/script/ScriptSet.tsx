import { useEffect } from 'react';
import type { StageView } from '../sunburst/views';
import { GoldWord } from './GoldWord';
import { numberWord } from './numberWord';
import { loadAhead } from './pieces';
import { SolidLines } from './SolidText';
import { WallAir } from './WallAir';
import '@fontsource/archivo-black/400.css';
import '@fontsource/gupter/400.css';
import '@fontsource/gupter/500.css';
import '@fontsource/herr-von-muellerhoff/400.css';
import '@fontsource-variable/crimson-pro/wght.css';
import '@fontsource-variable/crimson-pro/wght-italic.css';
import './ScriptSet.css';
import './ScriptScenes.css';

/** The first screen comes first; everything else is fetched once it has had this long. */
const SETTLE_MS = 2500;

/**
 * The Gold script design's set: a charcoal wall with the event's number standing off it in solid
 * white, the same number handwritten over it in gold, and gold dust, beads and balloons in the air.
 */
export function ScriptSet({
  view,
  digits,
  ending,
  flares,
}: {
  view: StageView;
  /** Up to four digits to stand on the wall in the title view. */
  digits: string | null;
  /** The "th" of "50th", or empty. */
  ending: string;
  /** Goes up by one for each gust of dust. */
  flares: number;
}) {
  useEffect(() => {
    const timer = setTimeout(() => {
      loadAhead().catch((error: unknown) => {
        console.error('Some solid lettering could not be fetched ahead of time.', error);
      });
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, []);

  const word = digits ? numberWord(digits) : null;
  return (
    <>
      <div className="wall-light" aria-hidden="true" />
      {digits ? (
        <div className="wall-number" data-length={digits.length} aria-hidden="true">
          <span className="solid solid--digit wall-number__digits">
            <SolidLines lines={[digits]} kind="digit" stand="right" />
            {ending ? (
              <span className="wall-number__ending">
                <SolidLines lines={[ending]} kind="digit" stand="right" />
              </span>
            ) : null}
            {word ? (
              <GoldWord key={word} text={word} upright className={`wall-number__word wall-number__word--${word}`} />
            ) : null}
          </span>
        </div>
      ) : null}
      <WallAir view={view} flares={flares} />
    </>
  );
}
