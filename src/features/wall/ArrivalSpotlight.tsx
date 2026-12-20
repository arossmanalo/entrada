import { useEffect, useState } from 'react';
import { KineticText } from '../../components/KineticText';

/** How long a new arrival holds the whole screen before joining the line of names. */
const HOLD_MS = 3600;
/** The shrink down into the line of names at the foot. */
const LEAVE_MS = 600;

interface Props {
  /** The newest arrival's identity; null while nobody has arrived. */
  newestKey: string | null;
  firstName: string;
}

/**
 * Each guest who arrives while the screen is up gets the whole stage for a few seconds, then
 * shrinks away toward the names at the foot. Whoever was newest when the screen opened is not
 * greeted again, so a reload doesn't replay an old welcome.
 */
export function ArrivalSpotlight({ newestKey, firstName }: Props) {
  const [baselineKey] = useState(newestKey);
  const [leavingKey, setLeavingKey] = useState<string | null>(null);
  const [doneKey, setDoneKey] = useState<string | null>(null);
  const active = newestKey !== null && newestKey !== baselineKey && newestKey !== doneKey;

  useEffect(() => {
    if (!active || newestKey === null) return;
    const leave = setTimeout(() => setLeavingKey(newestKey), HOLD_MS);
    const done = setTimeout(() => setDoneKey(newestKey), HOLD_MS + LEAVE_MS);
    return () => {
      clearTimeout(leave);
      clearTimeout(done);
    };
  }, [active, newestKey]);

  if (!active) return null;
  return (
    <div className="spotlight" data-leaving={leavingKey === newestKey ? '' : undefined} aria-hidden="true">
      <p className="spotlight__caption">Welcome</p>
      <KineticText key={newestKey} className="spotlight__name" text={firstName} effect="rise" delayMs={150} />
    </div>
  );
}
