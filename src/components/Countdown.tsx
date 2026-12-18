import { useEffect, useState, type ReactNode } from 'react';

interface Props {
  /** Seconds left as the server reported them when this data was fetched. */
  seconds: number;
  children: (secondsLeft: number) => ReactNode;
}

/**
 * Counts down from the server's figure using this device's steady clock, so a phone whose
 * clock is wrong still shows the right time. Give it a `key` that changes with each fetch.
 */
export function Countdown({ seconds, children }: Props) {
  const [start] = useState(() => performance.now());
  const [now, setNow] = useState(start);

  useEffect(() => {
    const timer = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(timer);
  }, []);

  return <>{children(Math.max(0, seconds - (now - start) / 1000))}</>;
}
