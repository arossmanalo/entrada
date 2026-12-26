import { useEffect, useState } from 'react';
import { CONNECTION_LIMIT, countConnections } from '../../api/connections';
import { isMissingSchema } from '../../api/errors';

const REFRESH_MS = 10_000;
/** From this share of the limit on, the host should know it is getting close. */
const NEARLY_FULL = 0.8;

/** How many pages hold a live connection, against what the Supabase plan allows. */
export function LiveConnections() {
  const [count, setCount] = useState<number | 'unknown' | null>(null);

  useEffect(() => {
    let ended = false;
    let asked = 0;
    const refresh = async () => {
      if (document.hidden) return;
      const mine = ++asked;
      const next = await countConnections().catch((error: unknown) =>
        // Without migration 0023 there is nothing to show. An old number would mislead.
        isMissingSchema(error) ? null : ('unknown' as const),
      );
      if (!ended && mine === asked) setCount(next);
    };
    const onShow = () => void refresh();
    const timer = setInterval(onShow, REFRESH_MS);
    document.addEventListener('visibilitychange', onShow);
    onShow();
    return () => {
      ended = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, []);

  if (count === null) return null;
  if (count === 'unknown') return <span className="tag">Live connections: can’t check</span>;
  const full = count >= CONNECTION_LIMIT;
  const close = count >= CONNECTION_LIMIT * NEARLY_FULL;
  return (
    <span
      className={close ? 'tag tag--warn' : 'tag'}
      title="Phones and screens getting live updates now, in all your events, and the most your Supabase plan allows. Closed pages drop off within about a minute."
    >
      {count} of {CONNECTION_LIMIT} live connections{full ? ': full' : close ? ': nearly full' : ''}
    </span>
  );
}
