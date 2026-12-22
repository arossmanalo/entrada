import { useEffect, type RefObject } from 'react';
import confetti from 'canvas-confetti';
import { useStageLight } from '../stage/stageLight';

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

/** Confetti in the event's colours and a flare from the sun, once, when `celebrate` turns true. */
export function useCelebration(ref: RefObject<HTMLElement | null>, celebrate: boolean): void {
  const { flare } = useStageLight();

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
  }, [ref, celebrate]);
}
