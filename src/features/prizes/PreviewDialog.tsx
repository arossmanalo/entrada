import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { EventThemeScope } from '../../components/EventThemeScope';
import { ANIMATION_IDS, type AnimationId } from '../../lib/raffle/animationChoice';
import type { EventTheme } from '../../lib/theme/eventTheme';
import { ANIMATIONS } from '../raffle/animations/registry';
import { shuffle } from '../raffle/animations/shared';
import { RevealPlayer } from '../raffle/RevealPlayer';
import { WinnerCard } from '../raffle/WinnerCard';
import './PreviewDialog.css';

interface Props {
  theme: EventTheme;
  /** Names to decorate the preview with; nothing is drawn or recorded. */
  names: readonly string[];
  onClose: () => void;
}

/** Practice any reveal animation in the event's theme without drawing anyone. */
export function PreviewDialog({ theme, names, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [animation, setAnimation] = useState<AnimationId>(ANIMATION_IDS[0]);
  const [run, setRun] = useState(0);
  const [finished, setFinished] = useState(false);
  const [pick, setPick] = useState(() => shuffle(names));

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  function replay(next: AnimationId) {
    setAnimation(next);
    setPick(shuffle(names));
    setFinished(false);
    setRun((count) => count + 1);
  }

  const winner = pick[0] ?? 'Sample Guest';
  return (
    <dialog ref={ref} className="dialog preview-dialog" onClose={onClose} aria-label="Animation preview">
      <div className="preview-dialog__bar">
        <label className="field">
          <span className="visually-hidden">Animation</span>
          <select
            className="select"
            value={animation}
            onChange={(event) => {
              const id = ANIMATION_IDS.find((value) => value === event.target.value);
              if (id) replay(id);
            }}
          >
            {ANIMATION_IDS.map((id) => (
              <option key={id} value={id}>
                {ANIMATIONS[id].name}
              </option>
            ))}
          </select>
        </label>
        <button className="btn" type="button" onClick={() => replay(animation)}>
          <RotateCcw size={16} aria-hidden="true" />
          Play again
        </button>
        <span className="muted preview-dialog__note">Practice only: nobody is drawn.</span>
        <button className="btn btn--quiet preview-dialog__close" type="button" onClick={onClose}>
          Close
        </button>
      </div>
      <EventThemeScope theme={theme} className="preview-dialog__stage">
        {finished ? (
          <WinnerCard name={winner} groupLabel={null} prizeName="Practice draw" status="won" celebrate />
        ) : (
          <RevealPlayer
            key={run}
            animation={animation}
            winner={winner}
            names={pick.slice(1, 31)}
            announce={{ eyebrow: 'Now drawing', title: 'Practice draw' }}
            onDone={() => setFinished(true)}
          />
        )}
      </EventThemeScope>
    </dialog>
  );
}
