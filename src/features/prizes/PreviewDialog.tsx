import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { ANIMATION_IDS, type AnimationId } from '../../lib/raffle/animationChoice';
import { DRAW_SECONDS } from '../../lib/raffle/drawLength';
import type { EventTheme } from '../../lib/theme/eventTheme';
import { Select } from '../../components/Select';
import { ANIMATIONS } from '../raffle/animations/registry';
import { shuffled } from '../raffle/animations/room/motion';
import { RevealPlayer } from '../raffle/RevealPlayer';
import { WinnerCard } from '../raffle/WinnerCard';
import { StageSet } from '../stage/StageSet';
import { DrawLengthField } from './DrawLengthField';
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
  const [seconds, setSeconds] = useState<number>(DRAW_SECONDS.usual);
  // The length belongs to a run, so moving the slider leaves the draw on stage alone.
  const [run, setRun] = useState({ id: 0, seconds });
  const [finished, setFinished] = useState(false);
  const [pick, setPick] = useState(() => shuffled(names, Math.random));

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  function replay(next: AnimationId) {
    setAnimation(next);
    setPick(shuffled(names, Math.random));
    setFinished(false);
    setRun(({ id }) => ({ id: id + 1, seconds }));
  }

  const winner = pick[0] ?? 'Sample Guest';
  return (
    <dialog ref={ref} className="dialog preview-dialog" onClose={onClose} aria-label="Animation preview">
      <div className="preview-dialog__bar">
        <label className="field">
          <span className="visually-hidden">Animation</span>
          <Select
            value={animation}
            onChange={(chosen) => {
              const id = ANIMATION_IDS.find((value) => value === chosen);
              if (id) replay(id);
            }}
            options={ANIMATION_IDS.map((id) => ({ value: id, label: ANIMATIONS[id].name }))}
          />
        </label>
        <DrawLengthField seconds={seconds} onChange={setSeconds} />
        <button className="btn" type="button" onClick={() => replay(animation)}>
          <RotateCcw size={16} aria-hidden="true" />
          Play again
        </button>
        <span className="muted preview-dialog__note">Practice only: nobody is drawn.</span>
        <button className="btn btn--quiet preview-dialog__close" type="button" onClick={onClose}>
          Close
        </button>
      </div>
      <StageSet theme={theme} className="preview-dialog__stage">
        <div className="preview-dialog__card">
          {finished ? (
            <WinnerCard name={winner} groupLabel={null} prizeName="Practice draw" status="won" celebrate />
          ) : (
            <RevealPlayer
              key={run.id}
              animation={animation}
              winner={winner}
              names={pick.slice(1, 31)}
              seconds={run.seconds}
              announce="Practice draw"
              onDone={() => setFinished(true)}
            />
          )}
        </div>
      </StageSet>
    </dialog>
  );
}
