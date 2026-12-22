import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { Skeleton } from '../../components/Skeleton';
import { errorMessage } from '../../api/errors';
import { addSeatTable, deleteSeatTable, loadSeating, setGuestTable, updateSeatTable, type SeatTable } from '../../api/seating';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useResource } from '../../hooks/useResource';
import { normalizeName } from '../../lib/names/normalize';
import { Select } from '../../components/Select';
import { useEventContext } from '../events/eventContext';
import './SeatingTab.css';

function TableRow({ table, seated, busy, onSave, onDelete }: {
  table: SeatTable;
  seated: number;
  busy: boolean;
  onSave: (name: string, capacity: number | null) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(table.name);
  const [capacity, setCapacity] = useState(table.capacity === null ? '' : String(table.capacity));
  const dirty = name.trim() !== table.name || capacity !== (table.capacity === null ? '' : String(table.capacity));
  const over = table.capacity !== null && seated > table.capacity;
  return (
    <li className="seating__table">
      <input className="input" aria-label="Table name" value={name} maxLength={60} onChange={(changeEvent) => setName(changeEvent.target.value)} />
      <input
        className="input seating__capacity"
        aria-label={`Seats at ${table.name}`}
        type="number"
        min={1}
        max={500}
        placeholder="Seats"
        value={capacity}
        onChange={(changeEvent) => setCapacity(changeEvent.target.value)}
      />
      <span className={over ? 'seating__count seating__count--over' : 'seating__count'}>
        {seated}
        {table.capacity !== null ? ` of ${table.capacity}` : ''} seated{over ? ' · over' : ''}
      </span>
      <span className="seating__row-actions">
        {dirty ? (
          <button
            className="btn btn--small"
            type="button"
            disabled={busy || !name.trim()}
            onClick={() => onSave(name.trim(), capacity ? Number(capacity) : null)}
          >
            Save
          </button>
        ) : null}
        <button className="btn btn--small btn--quiet" type="button" aria-label={`Delete ${table.name}`} onClick={onDelete}>
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </span>
    </li>
  );
}

export function SeatingTab() {
  const { event } = useEventContext();
  const load = useCallback(() => loadSeating(event.id), [event.id]);
  const data = useResource(load);
  const { reload } = data;
  const [newName, setNewName] = useState('');
  const [newCapacity, setNewCapacity] = useState('');
  const [search, setSearch] = useState('');
  const [unseatedOnly, setUnseatedOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<SeatTable | null>(null);

  const loaded = data.data?.kind === 'ok' ? data.data : null;
  const seatedCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const guest of loaded?.guests ?? []) {
      if (guest.tableId) counts.set(guest.tableId, (counts.get(guest.tableId) ?? 0) + 1);
    }
    return counts;
  }, [loaded]);

  async function act(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (actionError: unknown) {
      setError(errorMessage(actionError));
    } finally {
      setBusy(false);
      await reload();
    }
  }

  function add(formEvent: FormEvent) {
    formEvent.preventDefault();
    const name = newName.trim();
    if (!name) {
      setError('Give the table a name, like “Table 1” or “Family”.');
      return;
    }
    if (loaded?.tables.some((table) => table.name.toLowerCase() === name.toLowerCase())) {
      setError(`There is already a table called “${name}”.`);
      return;
    }
    void act(async () => {
      await addSeatTable(event.id, name, newCapacity ? Number(newCapacity) : null, loaded?.tables.length ?? 0);
      setNewName('');
      setNewCapacity('');
    });
  }

  if (data.data === null) {
    if (!data.error) return <Skeleton label="Loading seating…" />;
    return (
      <div className="notice notice--error" role="alert">
        <p>Couldn’t load seating. {data.error}</p>
        <button className="btn btn--small" type="button" onClick={() => void reload()}>
          Try again
        </button>
      </div>
    );
  }
  if (data.data.kind === 'unavailable' || !loaded) {
    return (
      <div className="notice notice--warn">
        <p>
          Seating needs a database update. In Supabase, open the SQL Editor and run <code>supabase/migrations/0009_seating.sql</code>{' '}
          (and the other new scripts), then reload this page.
        </p>
      </div>
    );
  }

  const query = normalizeName(search);
  const shown = loaded.guests.filter(
    (guest) => (!unseatedOnly || guest.tableId === null) && (!query || normalizeName(guest.fullName).includes(query)),
  );
  const unseated = loaded.guests.filter((guest) => guest.tableId === null).length;

  return (
    <div className="seating">
      <p className="muted">
        Each guest sees their table on their phone after checking in. You can also add a “Table” column to the guest
        import file.
      </p>
      {error ? (
        <div className="notice notice--error" role="alert">
          {error}
        </div>
      ) : null}

      <section className="section" aria-labelledby="tables-title">
        <h2 id="tables-title">Tables</h2>
        <form className="seating__add" onSubmit={add}>
          <label className="field">
            <span className="field__label">Table name</span>
            <input className="input" value={newName} maxLength={60} placeholder="e.g. Table 1" onChange={(changeEvent) => setNewName(changeEvent.target.value)} />
          </label>
          <label className="field seating__capacity-field">
            <span className="field__label">Seats (optional)</span>
            <input className="input" type="number" min={1} max={500} value={newCapacity} onChange={(changeEvent) => setNewCapacity(changeEvent.target.value)} />
          </label>
          <button className="btn" type="submit" disabled={busy}>
            Add table
          </button>
        </form>
        {loaded.tables.length === 0 ? (
          <p className="muted">No tables yet. Add them here or import a guest list with a table column.</p>
        ) : (
          <ul className="seating__tables">
            {loaded.tables.map((table) => (
              <TableRow
                key={`${table.id}-${table.name}-${table.capacity ?? ''}`}
                table={table}
                seated={seatedCount.get(table.id) ?? 0}
                busy={busy}
                onSave={(name, capacity) => void act(() => updateSeatTable(table.id, name, capacity))}
                onDelete={() => setDeleting(table)}
              />
            ))}
          </ul>
        )}
      </section>

      <section className="section" aria-labelledby="seat-guests-title">
        <h2 id="seat-guests-title">
          Guests <span className="muted tabular">({unseated} without a table)</span>
        </h2>
        <div className="seating__filters">
          <label className="field">
            <span className="field__label">Find a guest</span>
            <input className="input" type="search" value={search} onChange={(changeEvent) => setSearch(changeEvent.target.value)} />
          </label>
          <label className="check">
            <input type="checkbox" checked={unseatedOnly} onChange={(changeEvent) => setUnseatedOnly(changeEvent.target.checked)} />
            <span>Only guests without a table</span>
          </label>
        </div>
        {shown.length === 0 ? (
          <p className="muted">{loaded.guests.length === 0 ? 'Add guests first.' : 'No guests match.'}</p>
        ) : (
          <table className="table seating__guests">
            <thead>
              <tr>
                <th>Guest</th>
                <th className="seating__col-group">Group</th>
                <th>Table</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((guest) => (
                <tr key={guest.id}>
                  <td>{guest.fullName}</td>
                  <td className="seating__col-group">{guest.groupLabel ?? '—'}</td>
                  <td>
                    <Select
                      label={`Table for ${guest.fullName}`}
                      value={guest.tableId ?? ''}
                      disabled={busy || loaded.tables.length === 0}
                      onChange={(tableId) => void act(() => setGuestTable(guest.id, tableId || null))}
                      options={[
                        { value: '', label: 'No table' },
                        ...loaded.tables.map((table) => ({ value: table.id, label: table.name })),
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <ConfirmDialog
        open={deleting !== null}
        title="Delete this table?"
        confirmLabel="Delete table"
        danger
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          await deleteSeatTable(deleting.id);
          await reload();
        }}
      >
        <p>
          {deleting ? <strong>{deleting.name}</strong> : null} is removed and its {deleting ? (seatedCount.get(deleting.id) ?? 0) : 0}{' '}
          guests are left without a table. The guests themselves are kept.
        </p>
      </ConfirmDialog>
    </div>
  );
}
