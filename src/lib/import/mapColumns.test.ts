import { describe, expect, it } from 'vitest';
import { guessMapping, mappingProblem, rowsToGuests } from './mapColumns';

describe('guessMapping', () => {
  it('recognises common headers', () => {
    expect(guessMapping(['Full Name', 'E-mail', 'Department'])).toEqual({
      fullName: 'Full Name',
      email: 'E-mail',
      group: 'Department',
    });
    expect(guessMapping(['first_name', 'last_name'])).toEqual({ firstName: 'first_name', lastName: 'last_name' });
  });

  it('returns nothing for unknown headers', () => {
    expect(guessMapping(['A', 'B'])).toEqual({});
    expect(mappingProblem({})).not.toBeNull();
  });
});

describe('rowsToGuests', () => {
  it('builds guests from a full-name column', () => {
    const result = rowsToGuests(
      [{ Name: '  Ana  Cruz ', Email: 'ANA@x.com', Dept: 'IT' }],
      { fullName: 'Name', email: 'Email', group: 'Dept' },
    );
    expect(result.guests).toEqual([{ fullName: 'Ana Cruz', email: 'ana@x.com', groupLabel: 'IT', table: null }]);
    expect(result.skipped).toEqual([]);
  });

  it('reads a table column, tidying spaces', () => {
    const result = rowsToGuests([{ Name: 'Ana', Table: '  Table   3 ' }, { Name: 'Ben', Table: '' }], {
      fullName: 'Name',
      table: 'Table',
    });
    expect(result.guests.map((guest) => guest.table)).toEqual(['Table 3', null]);
    expect(guessMapping(['Name', 'Table No.']).table).toBe('Table No.');
  });

  it('joins first and last name columns', () => {
    const result = rowsToGuests([{ F: 'Juan', L: 'Dela Cruz' }], { firstName: 'F', lastName: 'L' });
    expect(result.guests[0]?.fullName).toBe('Juan Dela Cruz');
  });

  it('silently drops fully blank rows but reports rows with no name', () => {
    const result = rowsToGuests(
      [{ Name: '', Email: '' }, { Name: ' ', Email: 'x@y.com' }],
      { fullName: 'Name', email: 'Email' },
    );
    expect(result.guests).toEqual([]);
    expect(result.skipped).toEqual([{ rowNumber: 3, reason: 'No name' }]);
  });

  it('skips duplicates within the file', () => {
    const result = rowsToGuests([{ Name: 'José Peña' }, { Name: 'jose  pena' }], { fullName: 'Name' });
    expect(result.guests).toHaveLength(1);
    expect(result.skipped[0]?.rowNumber).toBe(3);
  });

  it('keeps same-name guests with different emails', () => {
    const result = rowsToGuests(
      [{ Name: 'Ana Cruz', Email: 'a@x.com' }, { Name: 'Ana Cruz', Email: 'b@x.com' }],
      { fullName: 'Name', email: 'Email' },
    );
    expect(result.guests).toHaveLength(2);
  });

  it('drops invalid emails but keeps the guest', () => {
    const result = rowsToGuests([{ Name: 'Ana', Email: 'not-an-email' }], { fullName: 'Name', email: 'Email' });
    expect(result.guests[0]?.email).toBeNull();
  });

  it('rejects very long names', () => {
    const result = rowsToGuests([{ Name: 'x'.repeat(200) }], { fullName: 'Name' });
    expect(result.guests).toEqual([]);
    expect(result.skipped[0]?.reason).toMatch(/longer/);
  });

  it('accepts numbers in cells', () => {
    const result = rowsToGuests([{ Name: 'Ana', Group: 12 }], { fullName: 'Name', group: 'Group' });
    expect(result.guests[0]?.groupLabel).toBe('12');
  });
});
