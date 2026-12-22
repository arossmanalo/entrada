import { useEffect, useState } from 'react';
import { GoldWord } from '../stage/script/GoldWord';
import { StageName } from '../stage/StageName';
import { useStageDesign, useStageLight, useStageMood } from '../stage/stageLight';

/** How long a new arrival holds the stage before the event's number comes back. */
const HOLD_MS = 3600;
const LEAVE_MS = 420;

interface Props {
  /** The newest arrival's identity; null while nobody has arrived. */
  newestKey: string | null;
  firstName: string;
}

/**
 * Each guest who arrives while the screen is up gets the stage for a few seconds: the lights go
 * down around their name and the sun flares behind it. Whoever was newest when the screen opened
 * is not greeted again, so a reload doesn't replay an old welcome.
 */
export function ArrivalSpotlight({ newestKey, firstName }: Props) {
  const { flare } = useStageLight();
  const design = useStageDesign();
  const [baselineKey] = useState(newestKey);
  const [leavingKey, setLeavingKey] = useState<string | null>(null);
  const [doneKey, setDoneKey] = useState<string | null>(null);
  const active = newestKey !== null && newestKey !== baselineKey && newestKey !== doneKey;
  const leaving = leavingKey === newestKey;
  useStageMood(active && !leaving ? 'show' : null);

  useEffect(() => {
    if (!active || newestKey === null) return;
    flare();
    const leave = setTimeout(() => setLeavingKey(newestKey), HOLD_MS);
    const done = setTimeout(() => setDoneKey(newestKey), HOLD_MS + LEAVE_MS);
    return () => {
      clearTimeout(leave);
      clearTimeout(done);
    };
  }, [active, newestKey, flare]);

  if (!active) return null;
  return (
    <div className="spotlight" data-leaving={leaving ? '' : undefined} aria-hidden="true">
      {design === 'gold-script' ? (
        <GoldWord key={`welcome-${newestKey}`} text="welcome" className="spotlight__script" />
      ) : (
        <p className="spotlight__caption">Welcome</p>
      )}
      <StageName key={newestKey} className="spotlight__name arrive" text={firstName} aspect={4} maxLines={1} />
    </div>
  );
}
