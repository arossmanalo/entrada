import { useEffect, useState } from 'react';
import { KineticText } from '../../components/KineticText';
import { sinceLabel } from '../../lib/time';

export interface ShownArrival {
  key: string;
  firstName: string;
  checkedInAt: string;
}

/** How often the "minutes ago" beside each name moves on. */
const TICK_MS = 30_000;

/**
 * The guest book: the latest arrivals stacked down the stage, newest at the top and largest,
 * each older name a step smaller and quieter, with how long ago they came in.
 */
export function ArrivalsBoard({ arrivals }: { arrivals: ShownArrival[] }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);

  return (
    <section className="wall__arrivals" aria-label="Latest arrivals">
      <p className="wall__arrivals-title">Just arrived</p>
      {arrivals.length === 0 ? (
        <p className="wall__waiting">The first name appears here as soon as someone checks in.</p>
      ) : (
        <ol className="wall__list">
          {arrivals.map((arrival, index) => (
            <li key={arrival.key} className={index === 0 ? 'wall__name wall__name--new' : 'wall__name'}>
              <span className="wall__name-text">
                {index === 0 ? <KineticText text={arrival.firstName} /> : arrival.firstName}
              </span>
              <span className="wall__name-since">{sinceLabel(arrival.checkedInAt, now)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
