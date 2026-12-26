import { useEffect, useMemo, useState } from 'react';
import { FitText } from '../../stage/FitText';
import type { Cue } from '../audio/cues';
import { playCues } from '../audio/stageAudio';
import { beats, clamp01 } from './room/motion';

interface Props {
  winner: string;
  names: readonly string[];
  seconds: number;
  /** When the draw began, on the page's clock; null while the prize is still being announced. */
  startedAt: number | null;
}

/** The winner stays up this long at the end. */
const HOLD_SECONDS = 1.6;
const NAMES_PER_SECOND = 3;
/** The last names stay up this many times longer than the first. */
const SLOWING = 5;

/** Names change in place, slower and slower, down to the winner: for screens that can't do 3D. */
export function PlainReveal({ winner, names, seconds, startedAt }: Props) {
  const others = useMemo(() => names.filter((name) => name !== winner), [names, winner]);
  const [shown, setShown] = useState(0);
  const changes = others.length === 0 ? 0 : Math.round((seconds - HOLD_SECONDS) * NAMES_PER_SECOND);

  useEffect(() => {
    if (startedAt === null) return;
    const gone = (performance.now() - startedAt) / 1000;
    const times = beats(changes, seconds - HOLD_SECONDS, SLOWING);
    const timers = times.map((time, index) =>
      setTimeout(() => setShown(index + 1), Math.max(0, time - gone) * 1000),
    );
    const ticks = times.map((time): Cue => ({ time, sound: 'tick' }));
    const hush = playCues([...ticks, { time: seconds - HOLD_SECONDS, sound: 'win' }], startedAt);
    return () => {
      timers.forEach(clearTimeout);
      hush();
    };
  }, [startedAt, seconds, changes]);

  if (startedAt === null) return null;
  const landed = shown >= changes;
  const name = landed ? winner : (others[shown % others.length] ?? winner);
  return (
    <div className="plain-reveal" data-landed={landed ? '' : undefined} aria-hidden="true">
      <FitText className="reveal__name" text={name} aspect={3.4} />
      <span className="plain-reveal__track">
        <span style={{ transform: `scaleX(${clamp01(changes === 0 ? 1 : shown / changes)})` }} />
      </span>
    </div>
  );
}
