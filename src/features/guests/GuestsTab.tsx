import { useCallback, useMemo, useState } from 'react';
import { Pencil, RotateCcw, Search, Trash2, Upload, UserPlus } from 'lucide-react';
import { showToast } from '../../components/toast';
import { Skeleton } from '../../components/Skeleton';
import { errorMessage } from '../../api/errors';
import { addGuest, checkInGuest, deleteGuest, listGuests, undoCheckIn, updateGuest } from '../../api/guests';
import type { GuestRow } from '../../api/types';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { HoldButton } from '../../components/HoldButton';
import { SlideMark } from '../../components/SlideMark';
import { useCheckInFeed } from '../../hooks/useCheckInFeed';
import { useResource } from '../../hooks/useResource';
import { normalizeName } from '../../lib/names/normalize';
import { formatClock } from '../../lib/time';
import { useEventContext } from '../events/eventContext';
import { GuestDialog } from './GuestDialog';
import { ImportDialog } from './ImportDialog';
import './GuestsTab.css';

type Filter = 'all' | 'in' | 'out';
type Dialog =
  | { kind: 'add' }
  | { kind: 'edit'; guest: GuestRow }
  | { kind: 'delete'; guest: GuestRow }
  | { kind: 'undo'; guest: GuestRow }
  | { kind: 'import' };

const PAGE = 200;

/** How a guest got in, when it wasn't the usual scan of the venue QR. */
const METHOD_LABELS = { qr_ticket: 'ticket scan', self: null, staff: 'by the host' } as const;

/** Up to two letters for a guest's mark: first and last word, or just the one word's. */
function initialsOf(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words.at(-1)?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

export function GuestsTab() {
  const { event } = useEventContext();
  const load = useCallback(() => listGuests(event.id), [event.id]);
  const guests = useResource(load);
  const { setData, reload } = guests;
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [visible, setVisible] = useState(PAGE);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [rowError, setRowError] = useState<string | null>(null);

  const all = useMemo(() => guests.data ?? [], [guests.data]);

  useCheckInFeed(event.id, (change) => {
    if (change.kind === 'insert') {
      // A walk-in who registered on the public form is not in our list yet.
      if (!all.some((guest) => guest.id === change.guestId)) {
        void reload();
        return;
      }
      setData((rows) =>
        rows.map((guest) =>
          guest.id === change.guestId
            ? { ...guest, checkInId: change.id, checkedInAt: change.checkedInAt, checkInMethod: change.method }
            : guest,
        ),
      );
    } else {
      setData((rows) =>
        rows.map((guest) =>
          guest.checkInId === change.id ? { ...guest, checkInId: null, checkedInAt: null, checkInMethod: null } : guest,
        ),
      );
    }
  });
  const checkedIn = all.filter((guest) => guest.checkedInAt !== null).length;
  // With no groups imported the column would only be a run of dashes.
  const hasGroups = all.some((guest) => guest.groupLabel !== null);
  const groups = useMemo(
    () => [...new Set(all.map((guest) => guest.groupLabel).filter((group): group is string => group !== null))].sort(),
    [all],
  );

  const filtered = useMemo(() => {
    const needle = normalizeName(query);
    return all.filter((guest) => {
      if (filter === 'in' && guest.checkedInAt === null) return false;
      if (filter === 'out' && guest.checkedInAt !== null) return false;
      if (!needle) return true;
      return (
        normalizeName(guest.fullName).includes(needle) ||
        (guest.email?.includes(needle) ?? false) ||
        normalizeName(guest.groupLabel ?? '').includes(needle)
      );
    });
  }, [all, query, filter]);

  async function withPending(guestId: string, action: () => Promise<void>) {
    if (pending.has(guestId)) return;
    setPending((current) => new Set(current).add(guestId));
    setRowError(null);
    try {
      await action();
    } catch (actionError: unknown) {
      setRowError(errorMessage(actionError));
    } finally {
      setPending((current) => {
        const next = new Set(current);
        next.delete(guestId);
        return next;
      });
    }
  }

  function toggleCheckIn(guest: GuestRow) {
    void withPending(guest.id, async () => {
      if (guest.checkedInAt) await undoCheckIn(guest.id);
      else await checkInGuest(event.id, guest.id);
      await reload();
      if (guest.checkedInAt) showToast(`Check-in undone for ${guest.fullName}`);
    });
  }

  return (
    <div className="guests">
      <div className="guests__summary">
        {guests.data ? (
          <p>
            <strong className="serial">{all.length}</strong> guests ·{' '}
            <strong className="serial">{checkedIn}</strong> checked in
          </p>
        ) : null}
        <div className="guests__actions">
          <button className="btn btn--primary" type="button" onClick={() => setDialog({ kind: 'add' })}>
            <UserPlus size={18} aria-hidden="true" />
            Add walk-in
          </button>
          <button className="btn" type="button" onClick={() => setDialog({ kind: 'import' })}>
            <Upload size={18} aria-hidden="true" />
            Import list
          </button>
        </div>
      </div>

      <div className="guests__filters">
        <label className="guests__search">
          <Search size={18} aria-hidden="true" />
          <span className="visually-hidden">Search guests</span>
          <input
            className="input"
            type="search"
            placeholder="Search by name, email or group"
            value={query}
            onChange={(changeEvent) => {
              setQuery(changeEvent.target.value);
              setVisible(PAGE);
            }}
          />
        </label>
        <div className="segmented" role="group" aria-label="Show">
          <SlideMark className="segmented__mark" selector=".segmented__item--on" activeKey={filter} />
          {(
            [
              ['all', 'Everyone'],
              ['in', 'Checked in'],
              ['out', 'Not yet'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={`segmented__item${filter === value ? ' segmented__item--on' : ''}`}
              aria-pressed={filter === value}
              onClick={() => {
                setFilter(value);
                setVisible(PAGE);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {guests.error ? (
        <div className="notice notice--error" role="alert">
          <p>Couldn’t load the guest list. {guests.error}</p>
          <button className="btn btn--small" type="button" onClick={() => void reload()}>
            Try again
          </button>
        </div>
      ) : null}
      {rowError ? (
        <div className="notice notice--error" role="alert">
          {rowError}
        </div>
      ) : null}

      {guests.data === null && guests.status === 'loading' ? <Skeleton label="Loading guests…" /> : null}

      {guests.data !== null && all.length === 0 ? (
        <div className="empty">
          <h3>No guests yet</h3>
          <p>
            Import a spreadsheet of registered guests, add walk-ins one by one, or just open check-in: anyone who signs
            in on the event page is added here.
          </p>
        </div>
      ) : null}

      {all.length > 0 && filtered.length === 0 ? <p className="muted">No guests match “{query}”.</p> : null}

      {filtered.length > 0 ? (
        <div className="guests__table-wrap">
          <table className="table guests__table">
            <thead>
              <tr>
                <th>Name</th>
                {hasGroups ? <th className="guests__col-group">Group</th> : null}
                <th>Status</th>
                <th>
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="stagger">
              {filtered.slice(0, visible).map((guest) => {
                const busy = pending.has(guest.id);
                return (
                  <tr key={guest.id}>
                    <td>
                      <div className="guests__who">
                        <span className="guests__initials" aria-hidden="true">
                          {initialsOf(guest.fullName)}
                        </span>
                        <span className="guests__identity">
                          <span className="guests__name">{guest.fullName}</span>
                          {guest.email ? <span className="guests__email">{guest.email}</span> : null}
                        </span>
                      </div>
                    </td>
                    {hasGroups ? (
                      <td className="guests__col-group">{guest.groupLabel ?? <span className="muted">—</span>}</td>
                    ) : null}
                    <td>
                      {guest.checkedInAt ? (
                        <span className="guests__status">
                          <span className="tag tag--ok">In at {formatClock(guest.checkedInAt, event.timezone)}</span>
                          {guest.checkInMethod ? METHOD_LABELS[guest.checkInMethod] : null}
                        </span>
                      ) : (
                        <span className="tag">Not yet</span>
                      )}
                    </td>
                    <td>
                      <div className="guests__row-actions">
                        {guest.checkedInAt ? (
                          // Undoing is rare and easy to hit by mistake at a busy door: it's a quiet
                          // row action that has to be held down, or confirmed from the keyboard.
                          <HoldButton
                            className="btn btn--small btn--quiet"
                            disabled={busy}
                            label={`Undo check-in for ${guest.fullName}`}
                            hint="Hold to undo check-in"
                            onHold={() => toggleCheckIn(guest)}
                            onPressWithoutHold={() => setDialog({ kind: 'undo', guest })}
                          >
                            <RotateCcw size={16} aria-hidden="true" />
                          </HoldButton>
                        ) : (
                          <button
                            className="btn btn--small btn--primary"
                            type="button"
                            disabled={busy}
                            onClick={() => toggleCheckIn(guest)}
                          >
                            {busy ? '…' : 'Check in'}
                          </button>
                        )}
                        <button
                          className="btn btn--small btn--quiet"
                          type="button"
                          aria-label={`Edit ${guest.fullName}`}
                          onClick={() => setDialog({ kind: 'edit', guest })}
                        >
                          <Pencil size={16} aria-hidden="true" />
                        </button>
                        <button
                          className="btn btn--small btn--quiet"
                          type="button"
                          aria-label={`Remove ${guest.fullName}`}
                          onClick={() => setDialog({ kind: 'delete', guest })}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length > visible ? (
            <button className="btn" type="button" onClick={() => setVisible((count) => count + PAGE)}>
              Show {Math.min(PAGE, filtered.length - visible)} more of {filtered.length - visible}
            </button>
          ) : null}
        </div>
      ) : null}

      {dialog?.kind === 'add' ? (
        <GuestDialog
          open
          title="Add a walk-in guest"
          submitLabel="Add guest"
          initial={{ fullName: '', email: null, groupLabel: null }}
          offerCheckIn
          groups={groups}
          onClose={() => setDialog(null)}
          onSubmit={async (guest, checkInNow) => {
            try {
              const created = await addGuest(event.id, guest, 'walk_in');
              if (checkInNow) await checkInGuest(event.id, created.id);
            } finally {
              // Also after a refusal: the name already on the list may have been added elsewhere.
              await reload();
            }
            showToast(checkInNow ? `${guest.fullName} added and checked in` : `${guest.fullName} added`);
          }}
        />
      ) : null}

      {dialog?.kind === 'edit' ? (
        <GuestDialog
          open
          title="Edit guest"
          submitLabel="Save"
          initial={{ fullName: dialog.guest.fullName, email: dialog.guest.email, groupLabel: dialog.guest.groupLabel }}
          offerCheckIn={false}
          groups={groups}
          onClose={() => setDialog(null)}
          onSubmit={async (guest) => {
            await updateGuest(dialog.guest.id, guest);
            setData((rows) =>
              rows.map((row) =>
                row.id === dialog.guest.id
                  ? { ...row, fullName: guest.fullName, email: guest.email, groupLabel: guest.groupLabel }
                  : row,
              ),
            );
            showToast('Guest saved');
          }}
        />
      ) : null}

      <ConfirmDialog
        open={dialog?.kind === 'delete'}
        title="Remove this guest?"
        confirmLabel="Remove guest"
        danger
        onClose={() => setDialog(null)}
        onConfirm={async () => {
          if (dialog?.kind !== 'delete') return;
          const removedId = dialog.guest.id;
          await deleteGuest(removedId);
          setData((rows) => rows.filter((row) => row.id !== removedId));
          showToast(`${dialog.guest.fullName} removed`);
        }}
      >
        <p>
          {dialog?.kind === 'delete' ? <strong>{dialog.guest.fullName}</strong> : null} will be removed with their
          check-in and any raffle wins. Their phone loses access to polls and activities.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.kind === 'undo'}
        title="Undo this check-in?"
        confirmLabel="Undo check-in"
        onClose={() => setDialog(null)}
        onConfirm={async () => {
          if (dialog?.kind !== 'undo') return;
          await undoCheckIn(dialog.guest.id);
          await reload();
          showToast(`Check-in undone for ${dialog.guest.fullName}`);
        }}
      >
        <p>
          {dialog?.kind === 'undo' ? <strong>{dialog.guest.fullName}</strong> : null} goes back to not yet checked in
          and leaves the raffle until they check in again.
        </p>
      </ConfirmDialog>

      <ImportDialog
        open={dialog?.kind === 'import'}
        eventId={event.id}
        existing={all}
        onImported={() => void reload()}
        onClose={() => setDialog(null)}
      />
    </div>
  );
}
