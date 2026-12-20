import { useCallback, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { Skeleton } from '../../components/Skeleton';
import { listDraws } from '../../api/draws';
import { errorMessage } from '../../api/errors';
import { listGuests } from '../../api/guests';
import { listPrizes } from '../../api/prizes';
import { useResource } from '../../hooks/useResource';
import { downloadBlob, downloadText } from '../../lib/download';
import { safeFileName, toCsv, toTable, type Column } from '../../lib/export/csv';
import { attendanceColumns, attendanceRows, winnerColumns, winnerRows } from '../../lib/export/eventExports';
import { useEventContext } from '../events/eventContext';

type Format = 'csv' | 'xlsx';
type Report = 'attendance' | 'winners';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

async function saveRows<T>(
  rows: readonly T[],
  columns: readonly Column<T>[],
  format: Format,
  baseName: string,
  sheetName: string,
): Promise<void> {
  if (format === 'csv') {
    downloadText(toCsv(rows, columns), `${baseName}.csv`, 'text/csv;charset=utf-8');
    return;
  }
  const XLSX = await import('xlsx');
  const sheet = XLSX.utils.aoa_to_sheet(toTable(rows, columns));
  sheet['!cols'] = columns.map((column) => ({ wch: Math.max(12, column.header.length + 2) }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, sheetName);
  const bytes: ArrayBuffer = XLSX.write(book, { type: 'array', bookType: 'xlsx' });
  downloadBlob(new Blob([bytes], { type: XLSX_TYPE }), `${baseName}.xlsx`);
}

interface FormatButtonsProps {
  label: string;
  busy: Format | null;
  disabled: boolean;
  onSave: (format: Format) => void;
}

function FormatButtons({ label, busy, disabled, onSave }: FormatButtonsProps) {
  return (
    <div className="export__buttons">
      <button className="btn" type="button" disabled={disabled} onClick={() => onSave('xlsx')}>
        <FileSpreadsheet size={18} aria-hidden="true" />
        {busy === 'xlsx' ? 'Preparing…' : `${label} as Excel`}
      </button>
      <button className="btn" type="button" disabled={disabled} onClick={() => onSave('csv')}>
        <FileText size={18} aria-hidden="true" />
        {busy === 'csv' ? 'Preparing…' : `${label} as CSV`}
      </button>
    </div>
  );
}

export function ExportTab() {
  const { event } = useEventContext();
  const load = useCallback(async () => {
    const [guests, draws, prizes] = await Promise.all([
      listGuests(event.id),
      listDraws(event.id),
      listPrizes(event.id),
    ]);
    return { guests, draws, prizes };
  }, [event.id]);
  const data = useResource(load);
  const { reload } = data;
  const [checkedInOnly, setCheckedInOnly] = useState(true);
  const [busy, setBusy] = useState<{ report: Report; format: Format } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save(report: Report, format: Format) {
    if (!data.data || busy) return;
    setBusy({ report, format });
    setError(null);
    const baseName = safeFileName(event.name);
    try {
      const { guests, draws, prizes } = data.data;
      if (report === 'attendance') {
        const suffix = checkedInOnly ? 'attendance' : 'guest-list';
        await saveRows(
          attendanceRows(guests, checkedInOnly),
          attendanceColumns(event.timezone),
          format,
          `${baseName}-${suffix}`,
          'Attendance',
        );
      } else {
        await saveRows(
          winnerRows(draws, prizes),
          winnerColumns(event.timezone, prizes),
          format,
          `${baseName}-winners`,
          'Winners',
        );
      }
    } catch (saveError: unknown) {
      setError(`Couldn’t create the file. ${errorMessage(saveError)}`);
    } finally {
      setBusy(null);
    }
  }

  if (!data.data) {
    return data.error ? (
      <div className="notice notice--error" role="alert">
        <p>Couldn’t load the event data. {data.error}</p>
        <button className="btn btn--small" type="button" onClick={() => void reload()}>
          Try again
        </button>
      </div>
    ) : (
      <Skeleton label="Loading export…" shape="page" />
    );
  }

  const { guests, draws } = data.data;
  const checkedIn = guests.filter((guest) => guest.checkedInAt !== null).length;
  const attendanceCount = checkedInOnly ? checkedIn : guests.length;
  const emptyAttendance = checkedInOnly
    ? 'Nobody has checked in yet, so there is nothing to export.'
    : 'The guest list is empty. Add or import guests first.';

  return (
    <div className="tab-body">
      {error ? (
        <div className="notice notice--error" role="alert">
          {error}
        </div>
      ) : null}

      <section className="section">
        <h2>Attendance</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={checkedInOnly}
            onChange={(change) => setCheckedInOnly(change.target.checked)}
          />
          <span>Only guests who checked in</span>
        </label>
        <p className="muted">
          {attendanceCount === 0
            ? emptyAttendance
            : `${attendanceCount} ${attendanceCount === 1 ? 'guest' : 'guests'}, with check-in times in ${event.timezone}.`}
        </p>
        <FormatButtons
          label="Download attendance"
          busy={busy?.report === 'attendance' ? busy.format : null}
          disabled={attendanceCount === 0 || busy !== null}
          onSave={(format) => void save('attendance', format)}
        />
      </section>

      <section className="section">
        <h2>Raffle winners</h2>
        <p className="muted">
          {draws.length === 0
            ? 'No winners drawn yet. Draw from the raffle stage and they appear here.'
            : `${draws.length} ${draws.length === 1 ? 'draw' : 'draws'}, in prize order. No-shows stay in the list, marked as such.`}
        </p>
        <FormatButtons
          label="Download winners"
          busy={busy?.report === 'winners' ? busy.format : null}
          disabled={draws.length === 0 || busy !== null}
          onSave={(format) => void save('winners', format)}
        />
      </section>
    </div>
  );
}
