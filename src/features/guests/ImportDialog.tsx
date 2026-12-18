import { useEffect, useMemo, useRef, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import { importGuests } from '../../api/guests';
import { assignTablesByName } from '../../api/seating';
import { isMissingSchema } from '../../api/errors';
import type { GuestRow } from '../../api/types';
import {
  guessMapping,
  mappingProblem,
  rowsToGuests,
  type ColumnMapping,
  type GuestField,
} from '../../lib/import/mapColumns';
import { readSpreadsheet, type Sheet } from '../../lib/import/readSpreadsheet';
import { normalizeName } from '../../lib/names/normalize';
import './ImportDialog.css';

const FIELD_LABELS: Record<GuestField, string> = {
  fullName: 'Full name',
  firstName: 'First name',
  lastName: 'Last name',
  email: 'Email',
  group: 'Group',
  table: 'Table',
};

interface Props {
  open: boolean;
  eventId: string;
  existing: readonly GuestRow[];
  onImported: () => void;
  onClose: () => void;
}

function guestKey(name: string, email: string | null): string {
  return `${normalizeName(name)}|${email?.toLowerCase() ?? ''}`;
}

export function ImportDialog({ open, eventId, existing, onImported, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const plan = useMemo(() => {
    if (!sheet || mappingProblem(mapping)) return null;
    const result = rowsToGuests(sheet.rows, mapping);
    const existingKeys = new Set(existing.map((guest) => guestKey(guest.fullName, guest.email)));
    const fresh = result.guests.filter((guest) => !existingKeys.has(guestKey(guest.fullName, guest.email)));
    const withTables = result.guests.filter((guest) => guest.table !== null).length;
    return { ...result, fresh, withTables, alreadyListed: result.guests.length - fresh.length };
  }, [sheet, mapping, existing]);

  function reset() {
    setFileName(null);
    setSheet(null);
    setMapping({});
    setProgress(null);
    setError(null);
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    reset();
    setReading(true);
    try {
      const read = await readSpreadsheet(file);
      setFileName(file.name);
      setSheet(read);
      setMapping(guessMapping(read.headers));
    } catch (readError: unknown) {
      setError(errorMessage(readError));
    } finally {
      setReading(false);
    }
  }

  async function handleImport() {
    if (!plan || (plan.fresh.length === 0 && plan.withTables === 0) || progress !== null) return;
    setProgress(0);
    setError(null);
    try {
      const inserted = await importGuests(eventId, plan.fresh, setProgress);
      if (plan.withTables > 0) {
        // Seat everyone in the file, including guests who were already on the list.
        const ids = new Map(existing.map((guest) => [guestKey(guest.fullName, guest.email), guest.id]));
        for (const guest of inserted) ids.set(guestKey(guest.fullName, guest.email), guest.id);
        const assignments = plan.guests.flatMap((guest) => {
          const id = ids.get(guestKey(guest.fullName, guest.email));
          return id && guest.table ? [{ guestId: id, table: guest.table }] : [];
        });
        try {
          await assignTablesByName(eventId, assignments);
        } catch (tableError: unknown) {
          onImported();
          setProgress(null);
          setError(
            isMissingSchema(tableError)
              ? 'Guests were added, but tables need a database update: run supabase/migrations/0009_seating.sql, then import the file again to seat everyone.'
              : `Guests were added, but tables weren’t assigned. ${errorMessage(tableError)}`,
          );
          return;
        }
      }
      onImported();
      reset();
      onClose();
    } catch (importError: unknown) {
      setError(`${errorMessage(importError)} Some rows may have been added; reload the list before importing again.`);
      onImported();
      setProgress(null);
    }
  }

  const problem = sheet ? mappingProblem(mapping) : null;

  return (
    <dialog
      ref={ref}
      className="dialog import-dialog"
      onClose={() => {
        reset();
        onClose();
      }}
      aria-labelledby="import-title"
    >
      <div className="dialog__body">
        <h2 id="import-title">Import a guest list</h2>
        <p className="muted">
          A CSV or Excel file with a header row. Guests already on the list are skipped, so importing the same file
          twice is safe.
        </p>

        <label className="import-dialog__drop">
          <FileSpreadsheet size={22} aria-hidden="true" />
          <span>{reading ? 'Reading…' : fileName ?? 'Choose a .csv or .xlsx file'}</span>
          <input
            type="file"
            className="visually-hidden"
            accept=".csv,.xlsx,.xls,.ods,text/csv"
            onChange={(event) => {
              void handleFile(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
        </label>

        {sheet ? (
          <div className="import-dialog__mapping">
            {(Object.keys(FIELD_LABELS) as GuestField[]).map((field) => (
              <label key={field} className="field">
                <span className="field__label">{FIELD_LABELS[field]}</span>
                <select
                  className="select"
                  value={mapping[field] ?? ''}
                  onChange={(event) => setMapping((current) => ({ ...current, [field]: event.target.value || undefined }))}
                >
                  <option value="">Not in file</option>
                  {sheet.headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        ) : null}

        {problem ? <div className="notice notice--warn">{problem}</div> : null}

        {plan ? (
          <div className="import-dialog__summary">
            <p>
              <strong className="tabular">{plan.fresh.length}</strong> new guests to add
              {plan.alreadyListed > 0 ? ` · ${plan.alreadyListed} already on the list` : ''}
              {plan.skipped.length > 0 ? ` · ${plan.skipped.length} rows skipped` : ''}
              {plan.withTables > 0 ? ` · ${plan.withTables} with a table` : ''}
            </p>
            {plan.fresh.length > 0 ? (
              <table className="table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Group</th>
                    {plan.withTables > 0 ? <th>Table</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {plan.fresh.slice(0, 5).map((guest, index) => (
                    <tr key={index}>
                      <td>{guest.fullName}</td>
                      <td>{guest.email ?? '—'}</td>
                      <td>{guest.groupLabel ?? '—'}</td>
                      {plan.withTables > 0 ? <td>{guest.table ?? '—'}</td> : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
            {plan.skipped.length > 0 ? (
              <details>
                <summary>Why rows were skipped</summary>
                <ul className="import-dialog__skipped">
                  {plan.skipped.slice(0, 50).map((row) => (
                    <li key={row.rowNumber}>
                      Row {row.rowNumber}: {row.reason}
                    </li>
                  ))}
                  {plan.skipped.length > 50 ? <li>…and {plan.skipped.length - 50} more</li> : null}
                </ul>
              </details>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <div className="notice notice--error" role="alert">
            {error}
          </div>
        ) : null}

        <div className="dialog__actions">
          <button className="btn" type="button" onClick={onClose} disabled={progress !== null}>
            Cancel
          </button>
          <button
            className="btn btn--primary"
            type="button"
            disabled={!plan || (plan.fresh.length === 0 && plan.withTables === 0) || progress !== null}
            onClick={() => void handleImport()}
          >
            {progress !== null
              ? `Adding… ${progress} of ${plan?.fresh.length ?? 0}`
              : plan && plan.fresh.length === 0 && plan.withTables > 0
                ? `Assign ${plan.withTables} tables`
                : `Add ${plan?.fresh.length ?? 0} guests`}
          </button>
        </div>
      </div>
    </dialog>
  );
}
