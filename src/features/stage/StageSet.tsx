import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { EventThemeScope } from '../../components/EventThemeScope';
import { mix } from '../../lib/theme/color';
import type { EventTheme } from '../../lib/theme/eventTheme';
import { glitterTile } from './foil';
import { RippleContext } from './ripple';
import type { SequinTones } from './sequins';
import { SequinWall } from './SequinWall';
import './StageSet.css';

interface Props {
  theme: EventTheme;
  /** The title card leaves wide wings of wall either side; everything else gets the wider card. */
  card?: 'title' | 'wide';
  className?: string;
  children: ReactNode;
}

/** The sequins carry no words, so they take the event's colours as chosen, unlifted. */
function tonesFor(main: string, accent: string): SequinTones {
  return {
    deep: mix(main, '#000000', 0.72),
    mid: mix(main, '#ffffff', 0.06),
    light: mix(main, '#ffffff', 0.5),
    hot: mix(accent, '#ffffff', 0.45),
  };
}

/**
 * The set every main screen scene plays on: a wall of sequins in the event's colours, and in
 * front of it the invitation's black evening card in its double frame. The set stays put
 * while the scenes on the card change, so the room never drops back to an empty screen.
 */
export function StageSet({ theme, card = 'wide', className, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  // By colour, not by theme object: each resync brings a new object with the same colours.
  const { primary, accent } = theme;
  const tones = useMemo(() => tonesFor(primary, accent), [primary, accent]);
  const [ripples, setRipples] = useState(0);
  const ripple = useCallback(() => setRipples((count) => count + 1), []);

  // The glitter on the large lettering: two tiles, one of which comes and goes over the other.
  useEffect(() => {
    let active = true;
    const urls: string[] = [];
    void Promise.all([glitterTile(tones, 50, 1), glitterTile(tones, 27, 0.4)]).then((tiles) => {
      if (!active) return;
      tiles.forEach((tile, index) => {
        if (!tile) return;
        const url = URL.createObjectURL(tile);
        urls.push(url);
        ref.current?.style.setProperty(index === 0 ? '--foil' : '--foil-glint', `url("${url}")`);
      });
    });
    return () => {
      active = false;
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, [tones]);

  return (
    <EventThemeScope theme={theme} room="set" className={['event-stage', className].filter(Boolean).join(' ')}>
      <div ref={ref} className={`set set--${card}`}>
        <SequinWall tones={tones} ripples={ripples} cardRef={cardRef} />
        <div ref={cardRef} className="set__card" aria-hidden="true">
          <span className="set__corner" />
          <span className="set__corner" />
          <span className="set__corner" />
          <span className="set__corner" />
        </div>
        <RippleContext.Provider value={ripple}>
          <div className="set__content">{children}</div>
        </RippleContext.Provider>
      </div>
    </EventThemeScope>
  );
}
