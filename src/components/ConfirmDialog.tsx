import { useEffect, useRef, useState, type ReactNode } from 'react';
import { errorMessage } from '../api/errors';

interface Props {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  /** If set, the person must type this exact text before confirming. */
  typeToConfirm?: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

export function ConfirmDialog({ open, title, children, confirmLabel, typeToConfirm, danger, onConfirm, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const canConfirm = !busy && (typeToConfirm === undefined || typed.trim() === typeToConfirm.trim());

  async function handleConfirm() {
    if (!canConfirm) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      setTyped('');
      onClose();
    } catch (confirmError: unknown) {
      setError(errorMessage(confirmError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} aria-labelledby="confirm-title">
      <div className="dialog__body">
        <h2 id="confirm-title">{title}</h2>
        {children}
        {typeToConfirm !== undefined ? (
          <label className="field">
            <span className="field__label">Type “{typeToConfirm}” to confirm</span>
            <input className="input" value={typed} onChange={(event) => setTyped(event.target.value)} />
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
          <button
            className={`btn ${danger ? 'btn--danger' : 'btn--primary'}`}
            type="button"
            disabled={!canConfirm}
            onClick={() => void handleConfirm()}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
