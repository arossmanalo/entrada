import { useEffect, useRef, useState, type FormEvent } from 'react';
import { errorMessage } from '../../api/errors';
import type { NewGuest } from '../../api/guests';
import { MAX_NAME_LENGTH } from '../../lib/import/mapColumns';
import { cleanName } from '../../lib/names/normalize';

interface Props {
  open: boolean;
  title: string;
  submitLabel: string;
  initial: NewGuest;
  /** Shown only when adding: check the guest in straight away. */
  offerCheckIn: boolean;
  groups: readonly string[];
  onSubmit: (guest: NewGuest, checkInNow: boolean) => Promise<void>;
  onClose: () => void;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function GuestDialog({ open, title, submitLabel, initial, offerCheckIn, groups, onSubmit, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [fullName, setFullName] = useState(initial.fullName);
  const [email, setEmail] = useState(initial.email ?? '');
  const [group, setGroup] = useState(initial.groupLabel ?? '');
  const [checkInNow, setCheckInNow] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const name = cleanName(fullName);
    const trimmedEmail = email.trim().toLowerCase();
    if (name.length < 2) {
      setError('Enter the guest’s full name.');
      return;
    }
    if (trimmedEmail && !EMAIL_PATTERN.test(trimmedEmail)) {
      setError('That email address doesn’t look right. Fix it or leave it blank.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(
        { fullName: name, email: trimmedEmail || null, groupLabel: group.trim() || null },
        offerCheckIn && checkInNow,
      );
      onClose();
    } catch (submitError: unknown) {
      setError(errorMessage(submitError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} aria-labelledby="guest-dialog-title">
      <form className="dialog__body" onSubmit={(event) => void handleSubmit(event)}>
        <h2 id="guest-dialog-title">{title}</h2>
        <label className="field">
          <span className="field__label">Full name</span>
          <input
            className="input"
            value={fullName}
            maxLength={MAX_NAME_LENGTH}
            required
            autoFocus
            onChange={(event) => setFullName(event.target.value)}
          />
        </label>
        <label className="field">
          <span className="field__label">Email (optional)</span>
          <input className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label className="field">
          <span className="field__label">Group (optional)</span>
          <input
            className="input"
            value={group}
            maxLength={80}
            list="guest-groups"
            onChange={(event) => setGroup(event.target.value)}
          />
          <datalist id="guest-groups">
            {groups.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <span className="field__hint">Department, section or ticket type. Prizes can be limited to one group.</span>
        </label>
        {offerCheckIn ? (
          <label className="check">
            <input type="checkbox" checked={checkInNow} onChange={(event) => setCheckInNow(event.target.checked)} />
            Check them in now
          </label>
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
            {busy ? 'Saving…' : submitLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
