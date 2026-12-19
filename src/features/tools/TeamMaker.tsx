import { useMemo, useState, type FormEvent } from 'react';
import { Monitor, Shuffle, Trash2 } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import { deleteTeamSplit, saveTeamSplit, showTeamsOnWall, type TeamSplitRow } from '../../api/tools';
import type { GuestRow } from '../../api/types';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { splitTeams } from '../../lib/teams';
import { formatClock } from '../../lib/time';

interface Props {
  eventId: string;
  timezone: string;
  checkedIn: readonly GuestRow[];
  splits: readonly TeamSplitRow[];
  wallSplitId: string | null;
  onChanged: () => Promise<void>;
}

export function TeamMaker({ eventId, timezone, checkedIn, splits, wallSplitId, onChanged }: Props) {
  const [name, setName] = useState('Teams');
  const [count, setCount] = useState(4);
  const [balance, setBalance] = useState(true);
  const [preview, setPreview] = useState<GuestRow[][] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<TeamSplitRow | null>(null);
  const hasGroups = checkedIn.some((guest) => guest.groupLabel);
  const names = useMemo(() => new Map(checkedIn.map((guest) => [guest.id, guest.fullName])), [checkedIn]);

  function make(formEvent?: FormEvent) {
    formEvent?.preventDefault();
    setError(null);
    if (checkedIn.length < 2) {
      setError('At least two guests need to be checked in to make teams.');
      return;
    }
    if (!Number.isInteger(count) || count < 2 || count > 50) {
      setError('Choose between 2 and 50 teams.');
      return;
    }
    const candidates = checkedIn.map((guest) => ({ ...guest, id: guest.id, group: guest.groupLabel }));
    setPreview(splitTeams(candidates, count, balance && hasGroups, Math.random));
  }

  async function act(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      await onChanged();
    } catch (actionError: unknown) {
      setError(errorMessage(actionError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="section tools__part" aria-labelledby="teams-title">
      <h2 id="teams-title">Team maker</h2>
      <p className="muted">Splits the {checkedIn.length} checked-in guests into teams. Guests see their team on their phone.</p>
      <form className="tools__row" onSubmit={make}>
        <label className="field">
          <span className="field__label">Name</span>
          <input className="input" value={name} maxLength={120} onChange={(changeEvent) => setName(changeEvent.target.value)} />
        </label>
        <label className="field tools__narrow">
          <span className="field__label">Teams</span>
          <input
            className="input"
            type="number"
            min={2}
            max={50}
            value={count}
            onChange={(changeEvent) => setCount(Number(changeEvent.target.value))}
          />
        </label>
        {hasGroups ? (
          <label className="check">
            <input type="checkbox" checked={balance} onChange={(changeEvent) => setBalance(changeEvent.target.checked)} />
            <span>Spread each group evenly</span>
          </label>
        ) : null}
        <button className="btn" type="submit">
          <Shuffle size={16} aria-hidden="true" /> {preview ? 'Shuffle again' : 'Make teams'}
        </button>
      </form>

      {error ? (
        <div className="notice notice--error" role="alert">
          {error}
        </div>
      ) : null}

      {preview ? (
        <div className="tools__preview">
          <ol className="tools__teams">
            {preview.map((team, index) => (
              <li key={index} className="tools__team">
                <h3>
                  Team {index + 1} <span className="muted tabular">({team.length})</span>
                </h3>
                <ul>
                  {team.map((guest) => (
                    <li key={guest.id}>
                      {guest.fullName}
                      {guest.groupLabel ? <span className="muted"> · {guest.groupLabel}</span> : null}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          <div className="tools__row">
            <button
              className="btn btn--primary"
              type="button"
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  await saveTeamSplit(eventId, name.trim() || 'Teams', preview.map((team) => team.map((guest) => guest.id)));
                  setPreview(null);
                })
              }
            >
              <Monitor size={16} aria-hidden="true" /> Save and show on main screen
            </button>
            <button className="btn btn--quiet" type="button" onClick={() => setPreview(null)}>
              Discard
            </button>
          </div>
        </div>
      ) : null}

      {splits.length > 0 ? (
        <ul className="tools__list">
          {splits.map((split) => (
            <li key={split.id} className="tools__item">
              <div>
                <strong>{split.name}</strong>
                <span className="muted">
                  {' '}
                  · {split.teamCount} teams · {split.members.length} people · {formatClock(split.createdAt, timezone)}
                </span>
                {wallSplitId === split.id ? <span className="tag tag--warn">On the main screen</span> : null}
                <details className="tools__details">
                  <summary>See teams</summary>
                  <ol>
                    {Array.from({ length: split.teamCount }, (_, index) => (
                      <li key={index}>
                        {split.members
                          .filter((member) => member.teamIndex === index)
                          .map((member) => names.get(member.guestId) ?? 'Removed guest')
                          .join(', ') || 'Nobody'}
                      </li>
                    ))}
                  </ol>
                </details>
              </div>
              <div className="tools__actions">
                <button className="btn btn--small" type="button" disabled={busy} onClick={() => void act(() => showTeamsOnWall(eventId, split.id))}>
                  <Monitor size={16} aria-hidden="true" /> Show on main screen
                </button>
                <button className="btn btn--small btn--quiet" type="button" aria-label={`Delete ${split.name}`} onClick={() => setDeleting(split)}>
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      <ConfirmDialog
        open={deleting !== null}
        title="Delete these teams?"
        confirmLabel="Delete teams"
        danger
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          await deleteTeamSplit(deleting.id);
          await onChanged();
        }}
      >
        <p>Guests stop seeing this team on their phones. This can’t be undone.</p>
      </ConfirmDialog>
    </section>
  );
}
