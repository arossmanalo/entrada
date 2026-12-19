import { useState, type FormEvent } from 'react';
import { Monitor, Pause, Play, RotateCcw } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import { setWall } from '../../api/polls';
import { timerControl, type TimerAction, type TimerState } from '../../api/tools';
import { Countdown } from '../../components/Countdown';
import { formatDuration } from '../../lib/time';

interface Props {
  eventId: string;
  timer: TimerState | null;
  onWall: boolean;
  onChanged: () => Promise<void>;
}

export function TimerPanel({ eventId, timer, onWall, onChanged }: Props) {
  const [minutes, setMinutes] = useState(5);
  const [seconds, setSeconds] = useState(0);
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(action: TimerAction, total?: number) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await timerControl(eventId, action, total, action === 'start' ? label.trim() : undefined);
      if (action === 'start') await setWall(eventId, { mode: 'timer', pollId: null });
      await onChanged();
    } catch (timerError: unknown) {
      setError(errorMessage(timerError));
    } finally {
      setBusy(false);
    }
  }

  function start(formEvent: FormEvent) {
    formEvent.preventDefault();
    const total = Math.floor(minutes) * 60 + Math.floor(seconds);
    if (!Number.isFinite(total) || total < 1 || total > 86400) {
      setError('Set a time between 1 second and 24 hours.');
      return;
    }
    void act('start', total);
  }

  return (
    <section className="section tools__part" aria-labelledby="timer-title">
      <h2 id="timer-title">Countdown timer</h2>
      <p className="muted">Shows full screen on the wall. Starting it puts it on the wall.</p>
      {timer ? (
        <div className="tools__timer">
          <p className="tools__digits tabular" aria-live="off">
            {timer.running ? (
              <Countdown key={`${timer.secondsLeft}`} seconds={timer.secondsLeft}>
                {(left) => (left > 0 ? formatDuration(Math.ceil(left)) : 'Time’s up')}
              </Countdown>
            ) : timer.secondsLeft > 0 ? (
              `${formatDuration(Math.ceil(timer.secondsLeft))} · paused`
            ) : (
              'Time’s up'
            )}
          </p>
          {timer.label ? <p className="muted">{timer.label}</p> : null}
          <div className="tools__actions">
            {timer.running ? (
              <button className="btn btn--small" type="button" disabled={busy} onClick={() => void act('pause')}>
                <Pause size={16} aria-hidden="true" /> Pause
              </button>
            ) : timer.secondsLeft > 0 ? (
              <button className="btn btn--small btn--primary" type="button" disabled={busy} onClick={() => void act('resume')}>
                <Play size={16} aria-hidden="true" /> Resume
              </button>
            ) : null}
            <button className="btn btn--small" type="button" disabled={busy} onClick={() => void act('reset')}>
              <RotateCcw size={16} aria-hidden="true" /> Clear timer
            </button>
            {!onWall ? (
              <button
                className="btn btn--small"
                type="button"
                disabled={busy}
                onClick={() => void setWall(eventId, { mode: 'timer', pollId: null }).then(onChanged)}
              >
                <Monitor size={16} aria-hidden="true" /> Show on main screen
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      <form className="tools__row" onSubmit={start}>
        <label className="field tools__narrow">
          <span className="field__label">Minutes</span>
          <input className="input" type="number" min={0} max={1440} value={minutes} onChange={(changeEvent) => setMinutes(Number(changeEvent.target.value))} />
        </label>
        <label className="field tools__narrow">
          <span className="field__label">Seconds</span>
          <input className="input" type="number" min={0} max={59} value={seconds} onChange={(changeEvent) => setSeconds(Number(changeEvent.target.value))} />
        </label>
        <label className="field">
          <span className="field__label">Label (optional)</span>
          <input className="input" value={label} maxLength={80} placeholder="e.g. Dinner is served in" onChange={(changeEvent) => setLabel(changeEvent.target.value)} />
        </label>
        <button className="btn btn--primary" type="submit" disabled={busy}>
          <Play size={16} aria-hidden="true" /> {timer ? 'Start new timer' : 'Start timer'}
        </button>
      </form>
      {error ? (
        <div className="notice notice--error" role="alert">
          {error}
        </div>
      ) : null}
    </section>
  );
}
