import { useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import { themeColor } from './animations/shared';
import './WinnerCard.css';

interface Props {
  name: string;
  groupLabel: string | null;
  prizeName: string;
  status: 'won' | 'claimed' | 'forfeited';
  /** Confetti once per winner; marking the prize claimed must not fire it again. */
  celebrate: boolean;
}

export function WinnerCard({ name, groupLabel, prizeName, status, celebrate }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || !celebrate) return;
    const colors = [
      themeColor(element, '--ev-primary', '#1f5c4a'),
      themeColor(element, '--ev-accent', '#d98e2b'),
      themeColor(element, '--ev-surface', '#ffffff'),
    ];
    const burst = (x: number, angle: number) =>
      void confetti({ particleCount: 90, spread: 70, angle, origin: { x, y: 0.75 }, colors, disableForReducedMotion: true });
    burst(0.15, 60);
    burst(0.85, 120);
    return () => {
      confetti.reset();
    };
  }, [celebrate]);

  return (
    <div ref={ref} className={`winner-card${status === 'forfeited' ? ' winner-card--forfeited' : ''}`} role="status">
      <span className="winner-card__prize">{prizeName}</span>
      <span className="winner-card__name">{name}</span>
      {groupLabel ? <span className="winner-card__group">{groupLabel}</span> : null}
      {status === 'forfeited' ? <span className="winner-card__note">No-show · prize goes back in the draw</span> : null}
      {status === 'claimed' ? <span className="winner-card__note">Prize claimed</span> : null}
    </div>
  );
}
