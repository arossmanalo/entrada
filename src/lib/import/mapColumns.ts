import { cleanName, normalizeName } from '../names/normalize';

export type GuestField = 'fullName' | 'firstName' | 'lastName' | 'email' | 'group' | 'table';

export type ColumnMapping = Partial<Record<GuestField, string>>;

export interface ImportedGuest {
  fullName: string;
  email: string | null;
  groupLabel: string | null;
  /** Table name for seating, if the file has one. */
  table: string | null;
}

export interface SkippedRow {
  /** 1-based row number as the organiser sees it in the spreadsheet (header is row 1). */
  rowNumber: number;
  reason: string;
}

export interface ImportResult {
  guests: ImportedGuest[];
  skipped: SkippedRow[];
}

export const MAX_NAME_LENGTH = 120;
export const MAX_TABLE_LENGTH = 60;

const HEADER_HINTS: Record<GuestField, string[]> = {
  fullName: ['full name', 'fullname', 'name', 'guest', 'guest name', 'attendee', 'participant', 'pangalan'],
  firstName: ['first name', 'firstname', 'given name', 'first'],
  lastName: ['last name', 'lastname', 'surname', 'family name', 'last'],
  email: ['email', 'e-mail', 'email address'],
  group: ['group', 'department', 'dept', 'section', 'team', 'company', 'organization', 'ticket type', 'category', 'class'],
  table: ['table', 'table no', 'table number', 'table name', 'table #', 'seat', 'seating', 'mesa'],
};

function headerKey(header: string): string {
  return header.toLowerCase().replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Best guess of which column holds which field, from the header names. */
export function guessMapping(headers: readonly string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const used = new Set<string>();
  for (const field of Object.keys(HEADER_HINTS) as GuestField[]) {
    const hints = HEADER_HINTS[field];
    const match = headers.find((header) => !used.has(header) && hints.some((hint) => headerKey(hint) === headerKey(header)));
    if (match) {
      mapping[field] = match;
      used.add(match);
    }
  }
  return mapping;
}

export function mappingProblem(mapping: ColumnMapping): string | null {
  if (mapping.fullName) return null;
  if (mapping.firstName) return null;
  return 'Choose the column that holds the name (or the first-name column).';
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cell(row: Record<string, unknown>, column: string | undefined): string {
  if (!column) return '';
  const value = row[column];
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

/** Turn spreadsheet rows into guests, skipping blanks and duplicates with a reason for each. */
export function rowsToGuests(rows: readonly Record<string, unknown>[], mapping: ColumnMapping): ImportResult {
  const guests: ImportedGuest[] = [];
  const skipped: SkippedRow[] = [];
  const seen = new Set<string>();

  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    const fullName = cleanName(
      mapping.fullName
        ? cell(row, mapping.fullName)
        : `${cell(row, mapping.firstName)} ${cell(row, mapping.lastName)}`,
    );
    const rawEmail = cell(row, mapping.email);
    const groupLabel = cell(row, mapping.group) || null;
    const table = cell(row, mapping.table).replace(/\s+/g, ' ').slice(0, MAX_TABLE_LENGTH).trim() || null;

    if (!fullName) {
      const isBlankRow = Object.values(row).every((value) => String(value ?? '').trim() === '');
      if (!isBlankRow) skipped.push({ rowNumber, reason: 'No name' });
      return;
    }
    if (fullName.length > MAX_NAME_LENGTH) {
      skipped.push({ rowNumber, reason: `Name is longer than ${MAX_NAME_LENGTH} characters` });
      return;
    }
    const email = rawEmail && EMAIL_PATTERN.test(rawEmail) ? rawEmail.toLowerCase() : null;
    const key = `${normalizeName(fullName)}|${email ?? ''}`;
    if (seen.has(key)) {
      skipped.push({ rowNumber, reason: `Duplicate of an earlier row (${fullName})` });
      return;
    }
    seen.add(key);
    guests.push({ fullName, email, groupLabel, table });
  });

  return { guests, skipped };
}
