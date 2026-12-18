import { useEffect, useRef, useState } from 'react';
import { padNames, shuffle, truncate, useLatest, type RevealProps, useTimers } from './shared';

const MAX_SLICES = 16;
const MIN_SLICES = 8;
const TURNS = 6;

function polar(angleDeg: number, radius: number): [number, number] {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return [radius * Math.cos(rad), radius * Math.sin(rad)];
}

/** A wheel of names eases to a stop with the winner under the pointer. */
export function PrizeWheel({ winner, names, onDone }: RevealProps) {
  const done = useLatest(onDone);
  const later = useTimers();
  const wheelRef = useRef<SVGGElement>(null);
  const [landed, setLanded] = useState(false);
  const [{ slices, winnerIndex }] = useState(() => {
    const decoys = padNames(names, winner, MIN_SLICES - 1).slice(0, MAX_SLICES - 1);
    const all = shuffle([winner, ...decoys]);
    return { slices: all, winnerIndex: all.indexOf(winner) };
  });
  const step = 360 / slices.length;

  useEffect(() => {
    const wheel = wheelRef.current;
    if (!wheel) return;
    const jitter = (Math.random() - 0.5) * step * 0.6;
    const end = TURNS * 360 - (winnerIndex * step + step / 2) + jitter;
    const animation = wheel.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${end}deg)` }], {
      duration: 6200,
      easing: 'cubic-bezier(0.1, 0.65, 0.08, 1)',
      fill: 'forwards',
    });
    let cancelled = false;
    animation.finished
      .then(() => {
        if (cancelled) return;
        setLanded(true);
        later(() => done.current(), 900);
      })
      .catch(() => undefined); // cancelled on unmount
    return () => {
      cancelled = true;
      animation.cancel();
    };
  }, [step, winnerIndex, done, later]);

  return (
    <div className="wheel" aria-hidden="true">
      <svg viewBox="-110 -118 220 228" className="wheel__svg">
        <g ref={wheelRef} className="wheel__rotor">
          {slices.map((name, index) => {
            const start = index * step;
            const [x1, y1] = polar(start, 100);
            const [x2, y2] = polar(start + step, 100);
            const tone = index % 2 === 0 ? 'a' : 'b';
            const isWinner = landed && index === winnerIndex;
            const mid = start + step / 2;
            return (
              <g key={index} className={`wheel__slice wheel__slice--${tone}${isWinner ? ' wheel__slice--won' : ''}`}>
                <path d={`M0,0 L${x1},${y1} A100,100 0 0 1 ${x2},${y2} Z`} />
                <text transform={`rotate(${mid}) translate(0,-56) rotate(90)`} textAnchor="middle" dominantBaseline="middle">
                  {truncate(name.split(' ')[0] ?? name, 11)}
                </text>
              </g>
            );
          })}
          <circle r="14" className="wheel__hub" />
        </g>
        <path d="M-9,-112 L9,-112 L0,-92 Z" className="wheel__pointer" />
      </svg>
    </div>
  );
}
