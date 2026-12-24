import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Shuffle } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import type { PrizeRow } from '../../api/types';
import { Select } from '../../components/Select';
import { ANIMATION_IDS, SHUFFLE } from '../../lib/raffle/animationChoice';
import { ANIMATIONS } from '../raffle/animations/registry';
import { DrawLengthField } from './DrawLengthField';

/** How to play a draw. The next draw starts from the same choice. */
export interface DrawStyle {
  animation: string;
  seconds: number;
}

interface Props {
  /** The prizes with some left to give, and how many. */
  prizes: readonly { prize: PrizeRow; left: number }[];
  initialPrizeId: string;
  initialStyle: DrawStyle;
  onDraw: (prizeId: string, style: DrawStyle) => Promise<void>;
  onClose: () => void;
}

/** Asks which prize to draw and how the main screen plays it, then draws. */
export function DrawDialog({ prizes, initialPrizeId, initialStyle, onDraw, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [prizeId, setPrizeId] = useState(initialPrizeId);
  const [animation, setAnimation] = useState(initialStyle.animation);
  const [seconds, setSeconds] = useState(initialStyle.seconds);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onDraw(prizeId, { animation, seconds });
      onClose();
    } catch (drawError: unknown) {
      setError(errorMessage(drawError));
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} aria-labelledby="draw-dialog-title">
      <form className="dialog__body" onSubmit={(event) => void handleSubmit(event)}>
        <h2 id="draw-dialog-title">Draw a winner</h2>
        <label className="field">
          <span className="field__label">Prize</span>
          <Select
            value={prizeId}
            onChange={setPrizeId}
            options={prizes.map(({ prize, left }) => ({
              value: prize.id,
              label: prize.name,
              hint: `${left} of ${prize.quantity} left${prize.groupLabel ? `, ${prize.groupLabel} only` : ''}`,
            }))}
          />
        </label>
        <label className="field">
          <span className="field__label">Animation</span>
          <Select
            value={animation}
            onChange={setAnimation}
            options={[
              { value: SHUFFLE, label: 'Shuffle', hint: 'A different one each draw' },
              ...ANIMATION_IDS.map((id) => ({ value: id, label: ANIMATIONS[id].name, hint: ANIMATIONS[id].description })),
            ]}
          />
        </label>
        <DrawLengthField seconds={seconds} onChange={setSeconds} hint="How long the room waits for the name." />
        {error ? (
          <div className="notice notice--error" role="alert">
            {error}
          </div>
        ) : null}
        <div className="dialog__actions">
          <button className="btn" type="button" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn--primary" type="submit" disabled={busy}>
            <Shuffle size={18} aria-hidden="true" />
            {busy ? 'Drawing…' : 'Draw now'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
