import { useState } from 'react';
import { Countdown } from '../../components/Countdown';

const RADIUS = 44;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * A ring that empties as the question's time runs out, with the seconds in its middle. The
 * server only reports the time left, so the first figure seen for a question counts as full;
 * key this by the question so each one starts a fresh ring.
 */
export function QuizTimer({ seconds }: { seconds: number }) {
  const [full] = useState(() => Math.max(seconds, 1));
  return (
    <Countdown key={seconds} seconds={seconds}>
      {(left) => (
        <span className="quiz-timer" role="timer" aria-label={`${Math.ceil(left)} seconds left`}>
          <svg className="quiz-timer__ring" viewBox="0 0 100 100" aria-hidden="true">
            <circle className="quiz-timer__track" cx="50" cy="50" r={RADIUS} />
            <circle
              className="quiz-timer__arc"
              cx="50"
              cy="50"
              r={RADIUS}
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - Math.min(left / full, 1))}
            />
          </svg>
          <span className="quiz-timer__seconds tabular">{Math.ceil(left)}</span>
        </span>
      )}
    </Countdown>
  );
}
