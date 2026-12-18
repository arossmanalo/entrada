import { useEffect, useMemo, useState } from 'react';
import { useLatest, type RevealProps } from './shared';

const CHARSET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const ROW = 16;
const TICK_MS = 55;

/** Break the name into board rows of at most ROW characters, at spaces where possible. */
function boardRows(name: string): string[] {
  const rows: string[] = [];
  let current = '';
  for (const word of name.toUpperCase().split(' ')) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= ROW) {
      current = next;
      continue;
    }
    if (current) rows.push(current);
    current = word;
    while (current.length > ROW) {
      rows.push(current.slice(0, ROW));
      current = current.slice(ROW);
    }
  }
  if (current) rows.push(current);
  return rows;
}

/** An airport departures board flips letter by letter until it spells the winner. */
export function SplitFlap({ winner, onDone }: RevealProps) {
  const done = useLatest(onDone);
  const rows = useMemo(() => boardRows(winner), [winner]);
  const cells = useMemo(() => rows.flatMap((row, r) => [...row].map((char, c) => ({ char, r, c }))), [rows]);
  const [settleAt] = useState(() => cells.map((_, index) => 900 + index * 110 + Math.floor(Math.random() * 350)));
  const [scramble] = useState(() =>
    cells.map(() => Array.from({ length: 32 }, () => CHARSET[Math.floor(Math.random() * CHARSET.length)] ?? 'A')),
  );
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const started = performance.now();
    const last = Math.max(0, ...settleAt);
    const timer = setInterval(() => {
      const now = performance.now() - started;
      setElapsed(now);
      if (now > last) clearInterval(timer);
    }, TICK_MS);
    const finish = setTimeout(() => done.current(), last + 900);
    return () => {
      clearInterval(timer);
      clearTimeout(finish);
    };
  }, [settleAt, done]);

  const tick = Math.floor(elapsed / TICK_MS);

  return (
    <div className="flap" aria-hidden="true">
      {rows.map((row, r) => (
        <div key={r} className="flap__row">
          {[...row].map((char, c) => {
            const index = cells.findIndex((cell) => cell.r === r && cell.c === c);
            const settled = elapsed >= (settleAt[index] ?? 0);
            const shown =
              char === ' ' ? ' ' : settled ? char : (scramble[index]?.[tick % 32] ?? char);
            return (
              <span key={c} className={`flap__cell${char === ' ' ? ' flap__cell--blank' : ''}`}>
                <span key={settled ? 'final' : tick} className="flap__char">
                  {shown}
                </span>
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
