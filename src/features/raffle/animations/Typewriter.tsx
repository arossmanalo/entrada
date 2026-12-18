import { useEffect, useState } from 'react';
import { padNames, shuffle, useLatest, type RevealProps } from './shared';

const ROLL = 18;
const TYPE_MS = 95;

/** Names roll past a typewriter line, slowing down, then the winner is typed out letter by letter. */
export function Typewriter({ winner, names, onDone }: RevealProps) {
  const done = useLatest(onDone);
  const [roll] = useState(() => shuffle(padNames(names, winner, ROLL)).slice(0, ROLL));
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState<number | null>(null);

  useEffect(() => {
    if (typed === null) {
      if (index >= roll.length) {
        const timer = setTimeout(() => setTyped(0), 450);
        return () => clearTimeout(timer);
      }
      // Each name stays a little longer than the last: 55 ms up to ~420 ms.
      const delay = 55 + Math.round(365 * (index / roll.length) ** 2.2);
      const timer = setTimeout(() => setIndex((value) => value + 1), delay);
      return () => clearTimeout(timer);
    }
    if (typed < winner.length) {
      const timer = setTimeout(() => setTyped((value) => (value ?? 0) + 1), TYPE_MS);
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(() => done.current(), 1000);
    return () => clearTimeout(timer);
  }, [index, typed, roll.length, winner.length, done]);

  const line = typed === null ? (roll[index] ?? '') : winner.slice(0, typed);
  const typing = typed !== null;

  return (
    <div className="type" aria-hidden="true">
      <p className="type__label">{typing ? 'And the winner is' : 'Rolling through the guest list'}</p>
      <p className={`type__line${typing ? ' type__line--typing' : ''}`}>
        {line}
        <span className="type__caret" />
      </p>
    </div>
  );
}
