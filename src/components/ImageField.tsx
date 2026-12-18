import { useId, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { errorMessage } from '../api/errors';
import { assetProblem, assetUrl, removeAsset } from '../api/storage';
import './ImageField.css';

interface Props {
  label: string;
  hint: string;
  path: string | null;
  /** Upload the file and save its path; resolves once the record points at it. */
  onUpload: (file: File) => Promise<void>;
  onRemove: () => Promise<void>;
  aspect?: 'square' | 'wide';
}

export function ImageField({ label, hint, path, onUpload, onRemove, aspect = 'square' }: Props) {
  const inputId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = assetUrl(path);

  async function run(action: () => Promise<void>, oldPath: string | null) {
    setBusy(true);
    setError(null);
    try {
      await action();
      if (oldPath) {
        // The record no longer points at the old file; if deleting it fails it just stays unused in storage.
        await removeAsset(oldPath).catch(() => undefined);
      }
    } catch (actionError: unknown) {
      setError(errorMessage(actionError));
    } finally {
      setBusy(false);
    }
  }

  function handleFile(file: File | undefined) {
    if (!file) return;
    const problem = assetProblem(file);
    if (problem) {
      setError(problem);
      return;
    }
    void run(() => onUpload(file), path);
  }

  return (
    <div className="image-field">
      <span className="field__label">{label}</span>
      <div className={`image-field__frame image-field__frame--${aspect}`}>
        {url ? <img src={url} alt={`Current ${label.toLowerCase()}`} /> : <span className="muted">None yet</span>}
      </div>
      <span className="field__hint">{hint}</span>
      <div className="image-field__actions">
        <label className={`btn btn--small${busy ? ' is-disabled' : ''}`} htmlFor={inputId}>
          <Upload size={16} aria-hidden="true" />
          {busy ? 'Uploading…' : url ? 'Replace' : 'Upload'}
        </label>
        <input
          id={inputId}
          className="visually-hidden"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          disabled={busy}
          onChange={(event) => {
            handleFile(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        {url ? (
          <button className="btn btn--small btn--quiet" type="button" disabled={busy} onClick={() => void run(onRemove, path)}>
            <X size={16} aria-hidden="true" />
            Remove
          </button>
        ) : null}
      </div>
      {error ? (
        <div className="notice notice--error" role="alert">
          {error}
        </div>
      ) : null}
    </div>
  );
}
