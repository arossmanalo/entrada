import { useState } from 'react';
import { Countdown } from '../../components/Countdown';
import { StageFigure } from '../stage/StageFigure';
import { useRayCountdown } from '../stage/stageLight';

function SecondsOnSun({ left, full }: { left: number; full: number }) {
  useRayCountdown(Math.min(left / full, 1));
  const seconds = Math.ceil(left);
  return (
    <StageFigure
      figure={seconds}
      caption={seconds === 1 ? 'second' : 'seconds'}
      word={seconds === 1 ? 'second' : 'seconds'}
      still={seconds === 1}
      timer={`${seconds} seconds left`}
    />
  );
}

/**
 * The seconds left stand on the sun while its rays go out one by one, or as solid numbers on the
 * wall while its dust settles. The server only reports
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
