import { useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import { themeColor } from './animations/shared';
import './WinnerCard.css';

interface Props {
  name: string;
  groupLabel: string | null;
  prizeName: string;
  status: 'won' | 'claimed' | 'forfeited';
  /** Plays the entrance and confetti once per winner; marking the prize claimed must not repeat them. */
  celebrate: boolean;
}

/** How long confetti keeps drifting down after the opening bursts. */
const RAIN_MS = 3200;
const RAIN_EVERY_MS = 180;

/** Cannons from both sides, a burst from the middle, then a slow fall from above. */
function celebrateWith(colors: string[]): () => void {
  const base = { colors, disableForReducedMotion: true, scalar: 1.15 };
  const cannon = (x: number, angle: number) =>
    void confetti({ ...base, particleCount: 120, spread: 70, startVelocity: 62, angle, origin: { x, y: 0.9 } });
  cannon(0.02, 62);
  cannon(0.98, 118);
  const burst = setTimeout(
    () => void confetti({ ...base, particleCount: 160, spread: 140, startVelocity: 42, origin: { x: 0.5, y: 0.5 } }),
    380,
  );
  const started = Date.now();
  const rain = setInterval(() => {
    if (Date.now() - started > RAIN_MS) {
      clearInterval(rain);
      return;
    }
    void confetti({
      ...base,
      particleCount: 5,
      startVelocity: 0,
      gravity: 0.55,
      ticks: 420,
      drift: Math.random() - 0.5,
      origin: { x: Math.random(), y: -0.05 },
    });
  }, RAIN_EVERY_MS);
  return () => {
    clearTimeout(burst);
    clearInterval(rain);
    confetti.reset();
  };
}

/** Gap between letters as the name cascades in. */
const LETTER_STEP_MS = 38;

/** The winner's name with each letter as its own piece, so it can cascade in. */
function CascadingName({ name }: { name: string }) {
  const words = name.split(' ');
  const starts = words.map((_, wordIndex) => words.slice(0, wordIndex).join('').length);
  return (
    <span className="winner-card__name">
      <span className="visually-hidden">{name}</span>
      {words.map((word, wordIndex) => (
        <span key={wordIndex} className="winner-card__word" aria-hidden="true">
          {[...word].map((letter, letterIndex) => (
            <span
              key={letterIndex}
              className="winner-card__letter"
              style={{ animationDelay: `${200 + ((starts[wordIndex] ?? 0) + letterIndex) * LETTER_STEP_MS}ms` }}
            >
              {letter}
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

export function WinnerCard({ name, groupLabel, prizeName, status, celebrate }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || !celebrate) return;
    return celebrateWith([
      themeColor(element, '--ev-primary', '#1f5c4a'),
      themeColor(element, '--ev-accent', '#d98e2b'),
      themeColor(element, '--ev-surface', '#ffffff'),
    ]);
  }, [celebrate]);

  return (
    <div
      ref={ref}
      className={`winner-card${status === 'forfeited' ? ' winner-card--forfeited' : ''}${celebrate ? ' winner-card--new' : ''}`}
      role="status"
    >
      <span className="winner-card__eyebrow">{status === 'forfeited' ? 'Drawn' : 'Winner'}</span>
      {celebrate ? <CascadingName name={name} /> : <span className="winner-card__name">{name}</span>}
      {groupLabel ? <span className="winner-card__group">{groupLabel}</span> : null}
      <span className="winner-card__prize">{prizeName}</span>
      {status === 'forfeited' ? <span className="winner-card__note">No-show · prize goes back in the draw</span> : null}
      {status === 'claimed' ? <span className="winner-card__note">Prize claimed</span> : null}
    </div>
  );
}
