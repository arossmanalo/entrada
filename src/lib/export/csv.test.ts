import { describe, expect, it } from 'vitest';
import { safeFileName, toCsv, toTable, type Column } from './csv';

interface Row {
  name: string;
  count: number | null;
}

const columns: Column<Row>[] = [
  { header: 'Name', value: (row) => row.name },
  { header: 'Count', value: (row) => row.count },
];

describe('toCsv', () => {
  it('starts with a BOM and uses CRLF', () => {
    expect(toCsv([{ name: 'Ana', count: 2 }], columns)).toBe('\uFEFFName,Count\r\nAna,2\r\n');
  });

  it('quotes commas, quotes and newlines', () => {
    const csv = toCsv([{ name: 'Cruz, "Ana"\nIT', count: null }], columns);
    expect(csv).toContain('"Cruz, ""Ana""\nIT",');
  });

  it('neutralises formula injection', () => {
    const csv = toCsv([{ name: '=HYPERLINK("http://x")', count: -1 }], columns);
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`);
    expect(csv).toContain(',-1');
  });

  it('handles no rows', () => {
    expect(toCsv([], columns)).toBe('\uFEFFName,Count\r\n');
  });
});

describe('toTable', () => {
  it('keeps numbers and neutralises text formulas', () => {
    expect(toTable([{ name: '@cmd', count: 3 }], columns)).toEqual([
      ['Name', 'Count'],
      ["'@cmd", 3],
    ]);
  });
});

describe('safeFileName', () => {
  it('keeps letters and digits', () => {
    expect(safeFileName('Año Nuevo / Party 2027')).toBe('Año-Nuevo-Party-2027');
    expect(safeFileName('///')).toBe('export');
  });
});
