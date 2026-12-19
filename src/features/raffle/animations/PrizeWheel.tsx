import { useEffect, useRef, useState } from 'react';
import { padNames, shuffle, truncate, useLatest, type RevealProps, useTimers } from './shared';

const MAX_SLICES = 16;
const MIN_SLICES = 8;
const TURNS = 7;
const SPIN_MS = 7600;
/** Fast start, then a long crawl so the last few slices are a real wait. */
const SPIN_EASING = 'cubic-bezier(0.08, 0.6, 0.04, 1)';

function polar(angleDeg: number, radius: number): [number, number] {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return [radius * Math.cos(rad), radius * Math.sin(rad)];
}

/** The wheel's current turn in degrees, read from its live transform. */
function currentAngle(element: Element): number {
  const matrix = new DOMMatrixReadOnly(getComputedStyle(element).transform);
  return (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI;
}

/**
 * A wheel of names spins under a pointer that flicks at every peg it passes, crawls the last
 * few slices, and stops with the winner's slice popping out.
 */
export function PrizeWheel({ winner, names, onDone }: RevealProps) {
  const done = useLatest(onDone);
  const later = useTimers();
  const wheelRef = useRef<SVGGElement>(null);
  const pointerRef = useRef<SVGGElement>(null);
  const [landed, setLanded] = useState(false);
  const [{ slices, winnerIndex }] = useState(() => {
    const decoys = padNames(names, winner, MIN_SLICES - 1).slice(0, MAX_SLICES - 1);
    const all = shuffle([winner, ...decoys]);
    return { slices: all, winnerIndex: all.indexOf(winner) };
  });
  const step = 360 / slices.length;

  useEffect(() => {
    const wheel = wheelRef.current;
    const pointer = pointerRef.current;
    if (!wheel || !pointer) return;
    const jitter = (Math.random() - 0.5) * step * 0.5;
    const end = TURNS * 360 - (winnerIndex * step + step / 2) + jitter;
    const animation = wheel.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${end}deg)` }], {
      duration: SPIN_MS,
      easing: SPIN_EASING,
      fill: 'forwards',
    });

    // Flick the pointer each time a peg passes under it.
    let frame = 0;
    let lastPeg = 0;
    const watch = () => {
      const angle = ((currentAngle(wheel) % 360) + 360) % 360;
      const peg = Math.floor(angle / step);
      if (peg !== lastPeg) {
        lastPeg = peg;
        pointer.animate([{ transform: 'rotate(-22deg)' }, { transform: 'rotate(0deg)' }], {
          duration: 160,
          easing: 'cubic-bezier(0.2, 0.8, 0.3, 1.4)',
        });
      }
      frame = requestAnimationFrame(watch);
    };
    frame = requestAnimationFrame(watch);

    let cancelled = false;
    animation.finished
      .then(() => {
        cancelAnimationFrame(frame);
        if (cancelled) return;
        setLanded(true);
        later(() => done.current(), 1300);
      })
      .catch(() => undefined); // cancelled on unmount
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      animation.cancel();
    };
  }, [step, winnerIndex, done, later]);

  return (
    <div className={`wheel${landed ? ' wheel--landed' : ''}`} aria-hidden="true">
      <svg viewBox="-120 -128 240 248" className="wheel__svg">
        <circle r="111" className="wheel__rim" />
        <g ref={wheelRef} className="wheel__rotor">
          {slices.map((name, index) => {
            const start = index * step;
            const [x1, y1] = polar(start, 100);
            const [x2, y2] = polar(start + step, 100);
            const tone = index % 2 === 0 ? 'a' : 'b';
            const isWinner = landed && index === winnerIndex;
            const mid = start + step / 2;
            const [pushX, pushY] = polar(mid, isWinner ? 7 : 0);
            return (
              <g
                key={index}
                className={`wheel__slice wheel__slice--${tone}${isWinner ? ' wheel__slice--won' : ''}`}
                style={{ transform: `translate(${pushX}px, ${pushY}px)` }}
              >
                <path d={`M0,0 L${x1},${y1} A100,100 0 0 1 ${x2},${y2} Z`} />
                <text transform={`rotate(${mid}) translate(0,-58) rotate(90)`} textAnchor="middle" dominantBaseline="middle">
                  {truncate(name.split(' ')[0] ?? name, 11)}
                </text>
              </g>
            );
          })}
          {slices.map((_, index) => {
            const [x, y] = polar(index * step, 104);
            return <circle key={`peg-${index}`} cx={x} cy={y} r="2.6" className="wheel__peg" />;
          })}
          <circle r="17" className="wheel__hub" />
          <circle r="7" className="wheel__hub-dot" />
        </g>
        <g ref={pointerRef} className="wheel__pointer">
          <path d="M-11,-122 L11,-122 L0,-95 Z" />
        </g>
      </svg>
    </div>
  );
}
