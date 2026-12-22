import { useContext, useEffect, useState } from 'react';
import { FitText } from '../stage/FitText';
import { RippleContext } from '../stage/ripple';

/** How long a new arrival holds the card before the event's name comes back. */
const HOLD_MS = 3600;
const LEAVE_MS = 500;

interface Props {
  /** The newest arrival's identity; null while nobody has arrived. */
  newestKey: string | null;
  firstName: string;
}

/**
 * Each guest who arrives while the screen is up gets the whole card for a few seconds, and the
 * wall behind it stirs. Whoever was newest when the screen opened is not greeted again, so a
 * reload doesn't replay an old welcome.
 */
export function ArrivalSpotlight({ newestKey, firstName }: Props) {
  const ripple = useContext(RippleContext);
  const [baselineKey] = useState(newestKey);
  const [leavingKey, setLeavingKey] = useState<string | null>(null);
  const [doneKey, setDoneKey] = useState<string | null>(null);
  const active = newestKey !== null && newestKey !== baselineKey && newestKey !== doneKey;

  useEffect(() => {
    if (!active || newestKey === null) return;
    ripple();
    const leave = setTimeout(() => setLeavingKey(newestKey), HOLD_MS);
    const done = setTimeout(() => setDoneKey(newestKey), HOLD_MS + LEAVE_MS);
    return () => {
      clearTimeout(leave);
      clearTimeout(done);
    };
  }, [active, newestKey, ripple]);

  if (!active) return null;
  return (
    <div className="spotlight" data-leaving={leavingKey === newestKey ? '' : undefined} aria-hidden="true">
      <p className="spotlight__caption">Welcome</p>
      <FitText key={newestKey} className="spotlight__name write-in" text={firstName} aspect={2.6} maxLines={2} foil />
    </div>
  );
}
