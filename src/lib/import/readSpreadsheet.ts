import Papa from 'papaparse';

export interface Sheet {
  headers: string[];
  rows: Record<string, unknown>[];
}

export const MAX_IMPORT_ROWS = 20000;

function isExcel(file: File): boolean {
  return /\.(xlsx|xls|ods)$/i.test(file.name);
}

function readCsv(file: File): Promise<Sheet> {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (header) => header.trim(),
      complete: (result) => {
        resolve({ headers: (result.meta.fields ?? []).filter(Boolean), rows: result.data });
      },
      error: (error) => reject(new Error(`Couldn’t read the CSV file: ${error.message}`)),
    });
  });
}

async function readExcel(file: File): Promise<Sheet> {
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(await file.arrayBuffer());
  const firstSheet = workbook.SheetNames[0];
  const sheet = firstSheet ? workbook.Sheets[firstSheet] : undefined;
  if (!sheet) return { headers: [], rows: [] };
  const headerRow = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false })[0] ?? [];
  const headers = headerRow.map((cell) => String(cell ?? '').trim()).filter(Boolean);
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '', raw: false });
  return { headers, rows };
}

/** Read the first sheet of a CSV or Excel file into header-keyed rows. */
export async function readSpreadsheet(file: File): Promise<Sheet> {
  const sheet = isExcel(file) ? await readExcel(file) : await readCsv(file);
  if (sheet.headers.length === 0) {
    throw new Error('The file has no header row. Put column names (like “Name”) in the first row.');
  }
  if (sheet.rows.length > MAX_IMPORT_ROWS) {
    throw new Error(`The file has ${sheet.rows.length} rows. Split it into files of ${MAX_IMPORT_ROWS} or fewer.`);
  }
  return sheet;
}
