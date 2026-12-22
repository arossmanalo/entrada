import { useState } from 'react';
import { Countdown } from '../../components/Countdown';
import { useRayCountdown } from '../stage/stageLight';

function SecondsOnSun({ left, full }: { left: number; full: number }) {
  useRayCountdown(Math.min(left / full, 1));
  return (
    <p className="sun-face" role="timer" aria-label={`${Math.ceil(left)} seconds left`}>
      <span className="sun-face__number">{Math.ceil(left)}</span>
      <span className="sun-face__caption">{Math.ceil(left) === 1 ? 'second' : 'seconds'}</span>
    </p>
  );
}

/**
 * The seconds left stand on the sun while its rays go out one by one. The server only reports
 * the time left, so the first figure seen for a question counts as full; key this by the
 * question so each starts afresh.
 */
export function QuizTimer({ seconds }: { seconds: number }) {
  const [full] = useState(() => Math.max(seconds, 1));
  return (
    <Countdown key={seconds} seconds={seconds}>
      {(left) => <SecondsOnSun left={left} full={full} />}
    </Countdown>
  );
}
