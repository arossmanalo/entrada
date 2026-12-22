import { useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import { FitText } from '../stage/FitText';
import { useStageLight, useStageMood } from '../stage/stageLight';
import './WinnerCard.css';

interface Props {
  name: string;
  groupLabel: string | null;
  prizeName: string;
  status: 'won' | 'claimed' | 'forfeited';
  /** Plays the entrance and confetti once per winner; marking the prize claimed must not repeat them. */
  celebrate: boolean;
}

/** Reads a theme colour (an `--ev-*` variable), which confetti can't look up for itself. */
function themeColor(element: Element, name: string, fallback: string): string {
  return getComputedStyle(element).getPropertyValue(name).trim() || fallback;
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

export function WinnerCard({ name, groupLabel, prizeName, status, celebrate }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const { flare } = useStageLight();
  // The sun rises behind a winner and sets again when they leave the stage.
  useStageMood(status === 'forfeited' ? null : 'triumph');

  useEffect(() => {
    if (celebrate) flare();
  }, [celebrate, flare]);

  useEffect(() => {
    const element = ref.current;
    if (!element || !celebrate) return;
    return celebrateWith([
      themeColor(element, '--ev-primary', '#1f5c4a'),
      themeColor(element, '--ev-accent', '#d98e2b'),
      themeColor(element, '--ev-text', '#ffffff'),
    ]);
  }, [celebrate]);

  return (
    <div ref={ref} className={`winner-card${status === 'forfeited' ? ' winner-card--forfeited' : ''}`} role="status">
      <span className="visually-hidden">{status === 'forfeited' ? 'Drawn: ' : 'Winner: '}</span>
      <FitText
        className="winner-card__name"
        text={name}
        aspect={3.4}
      />
      {groupLabel ? <span className="winner-card__group">{groupLabel}</span> : null}
      <span className="winner-card__prize">{prizeName}</span>
      {status === 'forfeited' ? <span className="winner-card__note">No-show, the prize goes back in the draw</span> : null}
      {status === 'claimed' ? <span className="winner-card__note">Prize claimed</span> : null}
    </div>
  );
}
