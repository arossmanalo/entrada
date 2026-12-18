import { useState, type FormEvent } from 'react';
import { Dices } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import { pickGuest, type PickRow } from '../../api/tools';
import { formatClock } from '../../lib/time';

interface Props {
  eventId: string;
  timezone: string;
  picks: readonly PickRow[];
  onChanged: () => Promise<void>;
}

export function PickerPanel({ eventId, timezone, picks, onChanged }: Props) {
  const [label, setLabel] = useState('');
  const [skipPicked, setSkipPicked] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  async function pick(formEvent: FormEvent) {
    formEvent.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      setPicked(await pickGuest(eventId, label.trim(), skipPicked));
      await onChanged();
    } catch (pickError: unknown) {
      setError(errorMessage(pickError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="section tools__part" aria-labelledby="picker-title">
      <h2 id="picker-title">Random picker</h2>
      <p className="muted">Picks a checked-in guest for a game or a task and reveals them on the wall. No prize involved.</p>
      <form className="tools__row" onSubmit={(formEvent) => void pick(formEvent)}>
        <label className="field">
          <span className="field__label">What for (optional)</span>
          <input className="input" value={label} maxLength={80} placeholder="e.g. Karaoke next" onChange={(changeEvent) => setLabel(changeEvent.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" checked={skipPicked} onChange={(changeEvent) => setSkipPicked(changeEvent.target.checked)} />
          <span>Skip people already picked</span>
        </label>
        <button className="btn btn--primary" type="submit" disabled={busy}>
          <Dices size={16} aria-hidden="true" /> {busy ? 'Picking…' : 'Pick someone'}
        </button>
      </form>
      {error ? (
        <div className="notice notice--error" role="alert">
          {error}
        </div>
      ) : null}
      {picked ? (
        <p className="tools__picked" aria-live="polite">
          Picked: <strong>{picked}</strong>
        </p>
      ) : null}
      {picks.length > 0 ? (
        <ul className="tools__log">
          {picks.map((pick) => (
            <li key={pick.id}>
              {formatClock(pick.pickedAt, timezone)} · {pick.fullName}
              {pick.label ? <span className="muted"> · {pick.label}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
