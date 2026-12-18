export interface Column<T> {
  header: string;
  value: (row: T) => string | number | null;
}

/**
 * A cell starting with = + - @ (or a tab/CR) is run as a formula by Excel and Sheets.
 * Names come from the public check-in form, so neutralise them.
 */
function neutraliseFormula(text: string): string {
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

function escapeCell(value: string | number | null): string {
  if (value === null) return '';
  const text = typeof value === 'number' ? String(value) : neutraliseFormula(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV with a BOM so Excel opens accented names correctly. */
export function toCsv<T>(rows: readonly T[], columns: readonly Column<T>[]): string {
  const lines = [columns.map((column) => escapeCell(column.header)).join(',')];
  for (const row of rows) {
    lines.push(columns.map((column) => escapeCell(column.value(row))).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/** Same rows as plain cell values, for spreadsheet export. */
export function toTable<T>(rows: readonly T[], columns: readonly Column<T>[]): (string | number)[][] {
  return [
    columns.map((column) => column.header),
    ...rows.map((row) =>
      columns.map((column) => {
        const value = column.value(row);
        if (value === null) return '';
        return typeof value === 'number' ? value : neutraliseFormula(value);
      }),
    ),
  ];
}

export function safeFileName(text: string): string {
  return text.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'export';
}
