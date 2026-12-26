import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import '@fontsource/righteous/400.css';
import { EventThemeScope } from '../../components/EventThemeScope';
import type { EventTheme } from '../../lib/theme/eventTheme';
import { champagne, metalFor, metalShade } from '../../lib/theme/metal';
import { ScriptSet } from './script/ScriptSet';
import { StageDesignContext, StageLightContext, StageMetalContext, type StageLight } from './stageLight';
import { Sunburst } from './Sunburst';
import { POSES, sunOnScreen, type StageView } from './sunburst/views';
import './StageSet.css';

/** The set has lettering of its own, whatever font the event uses elsewhere. */
const LETTERING = 'Righteous';

interface Props {
  theme: EventTheme;
  view?: StageView;
  /** Up to four digits to stand in front of the sun, or on the wall, in the title view. */
  digits?: string | null;
  /** The "th" of "50th", for a number that follows the name on the wall. */
  ending?: string;
  className?: string;
  children: ReactNode;
}

/** Words set on the sun belong to the games, so they stay put while the sun glides away. */
const GAME_SUN = sunOnScreen(POSES.side);

type StageStyle = CSSProperties & Record<`--${string}`, string | number>;

/** How much of the dust is left in the air when a countdown has run out. */
const LEAST_DUST = 0.25;

/**
 * The set every main screen scene plays on, in the design the event has chosen: a golden sun on a
 * polished stage, its rays in the event's colour, or a charcoal wall with gold handwriting and
 * dust. It stays up while the scenes change, and its light glides to where the next scene needs
 * it, so the room never drops back to an empty screen.
 */
export function StageSet({ theme, view = 'show', digits = null, ending = '', className, children }: Props) {
  const { primary, design } = theme;
  // By colour, not by theme object: each resync brings a new object with the same colours.
  const metal = useMemo(() => {
    const plain = metalFor(primary);
    return design === 'gold-script' ? champagne(plain) : plain;
  }, [primary, design]);
  const [painting, setPainting] = useState(false);
  const [flares, setFlares] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [mood, setMood] = useState<StageView | null>(null);
  const light = useMemo<StageLight>(
    () => ({ flare: () => setFlares((count) => count + 1), setCountdown, setMood }),
    [],
  );

  const shown = mood ?? view;
  const lit = countdown ?? 1;
  const scripted = design === 'gold-script';
  const sun = sunOnScreen(POSES[shown]);
  const style: StageStyle = {
    '--sun-right': sun.right,
    '--sun-up': sun.up,
    '--sun-radius': sun.radius,
    '--game-sun-right': GAME_SUN.right,
    '--game-sun-up': GAME_SUN.up,
    '--game-sun-radius': GAME_SUN.radius,
    '--set-metal': metalShade(metal, 1.2, 0.5),
    '--set-floor': metalShade(metal, 1.8, 0.025),
    '--set-title': scripted ? 'var(--ev-text)' : metalShade(metal, 0.5),
    '--lit': LEAST_DUST + (1 - LEAST_DUST) * lit,
  };

  return (
    <EventThemeScope theme={theme} room="set" className={['event-stage', className].filter(Boolean).join(' ')}>
      <div
        className={scripted ? 'set set--script' : 'set'}
        data-view={shown}
        data-number={theme.number}
        data-painting={painting ? '' : undefined}
        style={style}
      >
        <StageMetalContext.Provider value={metal}>
          <StageLightContext.Provider value={light}>
            <StageDesignContext.Provider value={design}>
              {scripted ? (
                <ScriptSet view={shown} digits={digits} ending={ending} number={theme.number} flares={flares} />
              ) : (
                <>
                  <div className="set__flat" aria-hidden="true">
                    <span className="set__flat-rays" />
                    <span className="set__flat-sun" />
                    <span className="set__flat-floor" />
                    {digits ? <span className="set__flat-number">{digits}</span> : null}
                  </div>
                  <Sunburst
                    metal={metal}
                    view={shown}
                    digits={digits}
                    family={LETTERING}
                    lit={lit}
                    flares={flares}
                    onPainting={setPainting}
                  />
                </>
              )}
              <div className="set__content">{children}</div>
            </StageDesignContext.Provider>
          </StageLightContext.Provider>
        </StageMetalContext.Provider>
      </div>
    </EventThemeScope>
  );
}
