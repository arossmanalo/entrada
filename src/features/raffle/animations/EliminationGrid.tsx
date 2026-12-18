import { useEffect, useState } from 'react';
import { padNames, shuffle, truncate, useLatest, type RevealProps } from './shared';

const CELLS = 24;
const ROUND_MS = 650;

/** A grid of names drops out in batches until only the winner is left. */
export function EliminationGrid({ winner, names, onDone }: RevealProps) {
  const done = useLatest(onDone);
  const [{ grid, winnerIndex, order }] = useState(() => {
    const decoys = names.length > 0 ? padNames(names, winner, CELLS - 1).slice(0, CELLS - 1) : [];
    const cells = shuffle([winner, ...decoys]);
    const index = cells.indexOf(winner);
    return {
      grid: cells,
      winnerIndex: index,
      order: shuffle(cells.map((_, i) => i).filter((i) => i !== index)),
    };
  });
  const [outCount, setOutCount] = useState(0);
  const finished = outCount >= order.length;

  useEffect(() => {
    if (finished) {
      const timer = setTimeout(() => done.current(), 1100);
      return () => clearTimeout(timer);
    }
    const remaining = order.length - outCount;
    // Big batches first, then one by one for the last few.
    const batch = remaining > 6 ? Math.ceil(remaining / 3) : 1;
    const timer = setTimeout(() => setOutCount((count) => count + batch), outCount === 0 ? 900 : ROUND_MS);
    return () => clearTimeout(timer);
  }, [outCount, order.length, finished, done]);

  const eliminated = new Set(order.slice(0, outCount));

  return (
    <div className="elim" aria-hidden="true">
      {grid.map((name, index) => (
        <span
          key={index}
          className={`elim__name${eliminated.has(index) ? ' elim__name--out' : ''}${
            finished && index === winnerIndex ? ' elim__name--won' : ''
          }`}
        >
          {truncate(name, 22)}
        </span>
      ))}
    </div>
  );
}
