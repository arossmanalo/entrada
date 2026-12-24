import { useEffect, useRef, useState, type FormEvent } from 'react';
import { errorMessage } from '../../api/errors';
import type { PrizeInput } from '../../api/prizes';
import type { PrizeRow } from '../../api/types';
import { Select } from '../../components/Select';
import { prizeProblem } from '../../lib/raffle/prizeProblem';

interface Props {
  prize: PrizeRow;
  groups: readonly string[];
  /** Quizzes a prize can be limited to; empty before migration 0005 or with no quizzes. */
  quizzes: readonly { id: string; title: string }[];
  onSubmit: (prize: PrizeInput) => Promise<void>;
  onClose: () => void;
}

/** Everything about a prize that the one-line add form leaves out. */
export function PrizeDialog({ prize, groups, quizzes, onSubmit, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(prize.name);
  const [description, setDescription] = useState(prize.description ?? '');
  const [quantity, setQuantity] = useState(String(prize.quantity));
  const [group, setGroup] = useState(prize.groupLabel ?? '');
  const [quizId, setQuizId] = useState(prize.quizId ?? '');
  const [quizTop, setQuizTop] = useState(String(prize.quizTop ?? 5));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const groupOptions = prize.groupLabel && !groups.includes(prize.groupLabel) ? [...groups, prize.groupLabel] : groups;

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const problem = prizeProblem(name, quantity);
    if (problem) {
      setError(problem);
      return;
    }
    const top = Number(quizTop);
    if (quizId && (!Number.isInteger(top) || top < 1 || top > 100)) {
      setError('Top players must be a whole number from 1 to 100.');
      return;
    }
    // Only send the quiz fields when there is a limit to set or clear, so prizes still
    // save on a database without migration 0013.
    const quizFields = quizId ? { quizId, quizTop: top } : prize.quizId ? { quizId: null, quizTop: null } : {};
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        ...quizFields,
        name: name.trim(),
        description: description.trim() || null,
        quantity: Number(quantity),
        groupLabel: group || null,
        imagePath: prize.imagePath,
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
        <h2 id="prize-dialog-title">Edit prize</h2>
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
          <Select
            value={group}
            onChange={setGroup}
            options={[
              { value: '', label: 'Everyone checked in' },
              ...groupOptions.map((option) => ({ value: option, label: `Only ${option}` })),
            ]}
          />
        </label>
        {quizzes.length > 0 ? (
          <div className="prize-dialog__quiz">
            <label className="field">
              <span className="field__label">Quiz players only (optional)</span>
              <Select
                value={quizId}
                onChange={setQuizId}
                options={[
                  { value: '', label: 'No quiz limit' },
                  ...quizzes.map((quiz) => ({ value: quiz.id, label: `Top players of ${quiz.title}` })),
                ]}
              />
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
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
