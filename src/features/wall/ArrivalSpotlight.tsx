import { useEffect, useState } from 'react';
import type { Arrival } from '../../api/public';
import { GoldWord } from '../stage/script/GoldWord';
import { StageName } from '../stage/StageName';
import { useStageDesign, useStageLight, useStageMood } from '../stage/stageLight';
import { joinQueue, nextInQueue, startQueue } from './arrivalQueue';

/** How long each new arrival holds the stage before the next one, or the event's number. */
const HOLD_MS = 3600;
const LEAVE_MS = 420;

/**
 * Each guest who arrives while the screen is up gets the stage for a few seconds: the lights go
 * down around their name and the sun flares behind it. When several arrive together they wait
 * their turn, and the lights stay down until the last of them has been greeted.
 */
export function ArrivalSpotlight({ arrivals }: { arrivals: readonly Arrival[] }) {
  const { flare } = useStageLight();
  const design = useStageDesign();
  const [queue, setQueue] = useState(() => startQueue(arrivals));
  const [leavingKey, setLeavingKey] = useState<string | null>(null);
  const joined = joinQueue(queue, arrivals);
  if (joined !== queue) setQueue(joined);

  const guest = joined.waiting[0];
  const key = guest?.key;
  const leaving = key !== undefined && leavingKey === key;
  const last = joined.waiting.length === 1;
  useStageMood(guest && !(leaving && last) ? 'show' : null);

  useEffect(() => {
    if (key === undefined) return;
    flare();
    const leave = setTimeout(() => setLeavingKey(key), HOLD_MS);
    const done = setTimeout(() => setQueue(nextInQueue), HOLD_MS + LEAVE_MS);
    return () => {
      clearTimeout(leave);
      clearTimeout(done);
    };
  }, [key, flare]);

  if (!guest) return null;
  return (
    <div
      key={guest.key}
      className="spotlight"
      data-leaving={leaving ? (last ? 'stage' : 'turn') : undefined}
      aria-hidden="true"
    >
      {design === 'gold-script' ? (
        <GoldWord text="welcome" className="spotlight__script" />
      ) : (
        <p className="spotlight__caption">Welcome</p>
      )}
      <StageName className="spotlight__name arrive" text={guest.firstName} aspect={4} maxLines={1} />
    </div>
  );
}
