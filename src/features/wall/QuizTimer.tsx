import { useState } from 'react';
import { Countdown } from '../../components/Countdown';

/**
 * The set's ornament put to work: the seconds stand in its diamond while the lines either side
 * draw in as the question's time runs out. The server only reports the time left, so the first
 * figure seen for a question counts as full; key this by the question so each starts afresh.
 */
export function QuizTimer({ seconds }: { seconds: number }) {
  const [full] = useState(() => Math.max(seconds, 1));
  return (
    <Countdown key={seconds} seconds={seconds}>
      {(left) => {
        const line = { transform: `scaleX(${Math.min(left / full, 1)})` };
        return (
          <span className="ornament quiz-timer" role="timer" aria-label={`${Math.ceil(left)} seconds left`}>
            <span className="ornament__line" style={line} />
            <span className="quiz-timer__diamond">
              <span className="tabular">{Math.ceil(left)}</span>
            </span>
            <span className="ornament__line" style={line} />
          </span>
        );
      }}
    </Countdown>
  );
}
