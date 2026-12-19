import { useEffect, useMemo, useRef, useState } from 'react';
import { padNames, truncate, useLatest, type RevealProps, useTimers } from './shared';

const STUBS = 14;

/** Ticket stubs tumble in a turning drum; one is pulled out and unfolds to the winner. */
export function RaffleDrum({ winner, names, onDone }: RevealProps) {
  const done = useLatest(onDone);
  const later = useTimers();
  const drumRef = useRef<HTMLDivElement>(null);
  const pulledRef = useRef<HTMLDivElement>(null);
  const [pulled, setPulled] = useState(false);
  const stubs = useMemo(
    () =>
      padNames(names, winner, STUBS)
        .slice(0, STUBS)
        .map((name, index) => ({
          name,
          x: 18 + ((index * 37) % 64),
          y: 22 + ((index * 53) % 58),
          r: (index * 47) % 180,
        })),
    [names, winner],
  );

  useEffect(() => {
    const drum = drumRef.current;
    if (!drum) return;
    const spin = drum.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(1260deg)' }], {
      duration: 3800,
      easing: 'cubic-bezier(0.45, 0, 0.25, 1)',
      fill: 'forwards',
    });
    let cancelled = false;
    let shake: Animation | undefined;
    spin.finished
      .then(() => {
        if (cancelled) return;
        // A last rattle of the drum before a ticket comes out.
        shake = drum.parentElement?.animate(
          [
            { transform: 'rotate(0deg)' },
            { transform: 'rotate(-4deg)' },
            { transform: 'rotate(4deg)' },
            { transform: 'rotate(-2deg)' },
            { transform: 'rotate(0deg)' },
          ],
          { duration: 520, easing: 'ease-in-out' },
        );
        return shake?.finished;
      })
      .then(() => {
        if (!cancelled) setPulled(true);
      })
      .catch(() => undefined); // cancelled on unmount
    return () => {
      cancelled = true;
      spin.cancel();
      shake?.cancel();
    };
  }, []);

  useEffect(() => {
    const stub = pulledRef.current;
    if (!pulled || !stub) return;
    const rise = stub.animate(
      [
        { transform: 'translateY(-30vh) scale(0.35) rotateX(88deg)', opacity: 0 },
        { transform: 'translateY(0) scale(1) rotateX(88deg)', opacity: 1, offset: 0.55 },
        { transform: 'translateY(0) scale(1) rotateX(0deg)', opacity: 1 },
      ],
      { duration: 1500, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'forwards' },
    );
    let cancelled = false;
    rise.finished
      .then(() => {
        if (!cancelled) later(() => done.current(), 700);
      })
      .catch(() => undefined); // cancelled on unmount
    return () => {
      cancelled = true;
      rise.cancel();
    };
  }, [pulled, done, later]);

  return (
    <div className="drum" aria-hidden="true">
      <div className={`drum__body${pulled ? ' drum__body--done' : ''}`}>
        <div className="drum__rotor" ref={drumRef}>
          {stubs.map((stub, index) => (
            <span
              key={index}
              className="drum__stub"
              style={{ left: `${stub.x}%`, top: `${stub.y}%`, transform: `translate(-50%, -50%) rotate(${stub.r}deg)` }}
            >
              {truncate(stub.name.split(' ')[0] ?? stub.name, 9)}
            </span>
          ))}
        </div>
      </div>
      {pulled ? (
        <div className="drum__ticket" ref={pulledRef}>
          <span className="drum__ticket-label">Winning ticket</span>
          <span className="drum__ticket-name">{winner}</span>
        </div>
      ) : null}
    </div>
  );
}
