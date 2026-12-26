import { useState } from 'react';
import { setRaffleSound } from '../../api/events';
import { errorMessage } from '../../api/errors';
import { useEventContext } from '../events/eventContext';
import { useScreenBlocked } from '../raffle/audio/screenSound';
import './RaffleSoundSwitch.css';

/** Turns the raffle's sounds on the main screen on and off. */
export function RaffleSoundSwitch() {
  const { event, replaceEvent } = useEventContext();
  const blocked = useScreenBlocked(event.id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Moves on the tap itself, and back if it couldn't be saved.
  const on = saving ? !event.raffleSound : event.raffleSound;

  async function toggle() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      replaceEvent(await setRaffleSound(event.id, !event.raffleSound));
    } catch (saveError: unknown) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="raffle-sound">
      <button
        className="raffle-sound__switch"
        type="button"
        role="switch"
        aria-checked={on}
        aria-busy={saving}
        onClick={() => void toggle()}
      >
        <span className="raffle-sound__track" aria-hidden="true" />
        Raffle sound
      </button>
      <p className="raffle-sound__note" role="status">
        {error ?? (on && blocked ? 'The browser is muting the main screen. Click anywhere on it once.' : null)}
      </p>
    </div>
  );
}
