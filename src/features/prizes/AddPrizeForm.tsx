import { useId, useRef, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import { prizeProblem } from '../../lib/raffle/prizeProblem';

/** Adds a prize from one line. It clears for the next one, so a whole list goes in from the keyboard. */
export function AddPrizeForm({ onAdd }: { onAdd: (name: string, quantity: number) => Promise<void> }) {
  const nameRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const problem = prizeProblem(name, quantity);
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      await onAdd(name.trim(), Number(quantity));
      setName('');
      setQuantity('1');
      nameRef.current?.focus();
    } catch (addError: unknown) {
      setError(errorMessage(addError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="add-prize" noValidate onSubmit={(event) => void handleSubmit(event)}>
      <label className="field add-prize__name">
        <span className="field__label">Prize</span>
        <input
          ref={nameRef}
          className="input"
          value={name}
          maxLength={120}
          placeholder="e.g. 55-inch TV"
          autoComplete="off"
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="field add-prize__quantity">
        <span className="field__label">How many</span>
        <input
          className="input"
          type="number"
          min={1}
          max={1000}
          inputMode="numeric"
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
        />
      </label>
      <button className="btn" type="submit" disabled={busy}>
        <Plus size={18} aria-hidden="true" />
        {busy ? 'Adding…' : 'Add prize'}
      </button>
      {error ? (
        <p id={errorId} className="notice notice--error add-prize__error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
