import { useRef } from 'react';
import { GoldWord } from '../stage/script/GoldWord';
import { StageName } from '../stage/StageName';
import { useStageDesign, useStageMood } from '../stage/stageLight';
import { useCelebration } from './useCelebration';
import './WinnerCard.css';

interface Props {
  name: string;
  groupLabel: string | null;
  prizeName: string;
  status: 'won' | 'claimed' | 'forfeited';
  /** Plays the entrance and confetti once per winner; marking the prize claimed must not repeat them. */
  celebrate: boolean;
}

/** A winner in lettering alone, for where there is no draw on stage to show them. */
export function WinnerCard({ name, groupLabel, prizeName, status, celebrate }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const design = useStageDesign();
  // The sun rises behind a winner and sets again when they leave the stage.
  useStageMood(status === 'forfeited' ? null : 'triumph');
  useCelebration(ref, celebrate);

  return (
    <div ref={ref} className={`winner-card${status === 'forfeited' ? ' winner-card--forfeited' : ''}`} role="status">
      <span className="visually-hidden">{status === 'forfeited' ? 'Drawn: ' : 'Winner: '}</span>
      <StageName className="winner-card__name" text={name} aspect={design === 'gold-script' ? 2.4 : 3.4} />
      {groupLabel ? <span className="winner-card__group">{groupLabel}</span> : null}
      <span className="winner-card__prize">{prizeName}</span>
      {status === 'forfeited' ? <span className="winner-card__note">No-show, the prize goes back in the draw</span> : null}
      {status === 'claimed' ? <span className="winner-card__note">Prize claimed</span> : null}
      {design === 'gold-script' && status !== 'forfeited' ? (
        <GoldWord text="congratulations" className="winner-card__script" />
      ) : null}
    </div>
  );
}
