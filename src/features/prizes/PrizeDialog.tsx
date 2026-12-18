import { useEffect, useRef, useState, type FormEvent } from 'react';
import { errorMessage } from '../../api/errors';
import type { PrizeInput } from '../../api/prizes';
import { ANIMATION_IDS, SHUFFLE } from '../../lib/raffle/animationChoice';
import { ANIMATIONS } from '../raffle/animations/registry';

interface Props {
  title: string;
  submitLabel: string;
  initial: PrizeInput;
  groups: readonly string[];
  /** Quizzes a prize can be limited to; empty before migration 0005 or with no quizzes. */
  quizzes: readonly { id: string; title: string }[];
  onSubmit: (prize: PrizeInput) => Promise<void>;
  onClose: () => void;
}

export function PrizeDialog({ title, submitLabel, initial, groups, quizzes, onSubmit, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description ?? '');
  const [quantity, setQuantity] = useState(String(initial.quantity));
  const [group, setGroup] = useState(initial.groupLabel ?? '');
  const [animation, setAnimation] = useState(initial.animation);
  const [quizId, setQuizId] = useState(initial.quizId ?? '');
  const [quizTop, setQuizTop] = useState(String(initial.quizTop ?? 5));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const groupOptions = initial.groupLabel && !groups.includes(initial.groupLabel) ? [...groups, initial.groupLabel] : groups;

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const count = Number(quantity);
    if (!name.trim()) {
      setError('Give the prize a name.');
      return;
    }
    if (!Number.isInteger(count) || count < 1 || count > 1000) {
      setError('Quantity must be a whole number from 1 to 1000.');
      return;
    }
    const top = Number(quizTop);
    if (quizId && (!Number.isInteger(top) || top < 1 || top > 100)) {
      setError('Top players must be a whole number from 1 to 100.');
      return;
    }
    // Only send the quiz fields when there is a limit to set or clear, so prizes still
    // save on a database without migration 0013.
    const quizFields = quizId ? { quizId, quizTop: top } : initial.quizId ? { quizId: null, quizTop: null } : {};
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        ...quizFields,
        name: name.trim(),
        description: description.trim() || null,
        quantity: count,
        groupLabel: group || null,
        animation,
        imagePath: initial.imagePath,
      });
      onClose();
    } catch (submitError: unknown) {
      setError(errorMessage(submitError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} aria-labelledby="prize-dialog-title">
      <form className="dialog__body" onSubmit={(event) => void handleSubmit(event)}>
        <h2 id="prize-dialog-title">{title}</h2>
        <label className="field">
          <span className="field__label">Prize</span>
          <input
            className="input"
            value={name}
            maxLength={120}
            required
            autoFocus
            placeholder="e.g. 55-inch TV"
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="field">
          <span className="field__label">Description (optional)</span>
          <textarea
            className="textarea"
            value={description}
            maxLength={500}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        <label className="field">
          <span className="field__label">How many to give away</span>
          <input
            className="input"
            type="number"
            min={1}
            max={1000}
            inputMode="numeric"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
          />
          <span className="field__hint">Each unit is its own draw, so 5 mugs means 5 winners.</span>
        </label>
        <label className="field">
          <span className="field__label">Who can win</span>
          <select className="select" value={group} onChange={(event) => setGroup(event.target.value)}>
            <option value="">Everyone checked in</option>
            {groupOptions.map((option) => (
              <option key={option} value={option}>
                Only {option}
              </option>
            ))}
          </select>
        </label>
        {quizzes.length > 0 ? (
          <div className="prize-dialog__quiz">
            <label className="field">
              <span className="field__label">Quiz players only (optional)</span>
              <select className="select" value={quizId} onChange={(event) => setQuizId(event.target.value)}>
                <option value="">No quiz limit</option>
                {quizzes.map((quiz) => (
                  <option key={quiz.id} value={quiz.id}>
                    Top players of {quiz.title}
                  </option>
                ))}
              </select>
            </label>
            {quizId ? (
              <label className="field prize-dialog__top">
                <span className="field__label">How many top players</span>
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={100}
                  inputMode="numeric"
                  value={quizTop}
                  onChange={(event) => setQuizTop(event.target.value)}
                />
              </label>
            ) : null}
            {quizId ? <span className="field__hint">Ties at the cut-off are all in the draw.</span> : null}
          </div>
        ) : null}
        <label className="field">
          <span className="field__label">Reveal animation</span>
          <select className="select" value={animation} onChange={(event) => setAnimation(event.target.value)}>
            <option value={SHUFFLE}>Shuffle (a different one each draw)</option>
            {ANIMATION_IDS.map((id) => (
              <option key={id} value={id}>
                {ANIMATIONS[id].name}: {ANIMATIONS[id].description}
              </option>
            ))}
          </select>
        </label>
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
            {busy ? 'Saving…' : submitLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
