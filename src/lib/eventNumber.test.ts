import { describe, expect, it } from 'vitest';
import { splitAtNumber } from './eventNumber';

describe('splitAtNumber', () => {
  it('takes the name apart at the number, wherever it stands', () => {
    expect(splitAtNumber('Rosalie’s 50th Birthday')).toEqual({
      number: '50',
      ending: 'th',
      before: 'Rosalie’s',
      after: 'Birthday',
    });
    expect(splitAtNumber('Year-End Party 2026')).toEqual({
      number: '2026',
      ending: '',
      before: 'Year-End Party',
      after: '',
    });
    expect(splitAtNumber('25 Years of Marriage')).toEqual({
      number: '25',
      ending: '',
      before: '',
      after: 'Years of Marriage',
    });
  });

  it('writes the ending small however the host typed it', () => {
    expect(splitAtNumber('MIA’S 1ST BIRTHDAY')?.ending).toBe('st');
  });

  it('leaves names without a number of their own alone', () => {
    for (const name of ['Company Night', '7-Eleven Party', 'Q4 Kickoff', '']) expect(splitAtNumber(name), name).toBeNull();
  });

  it('leaves a number buried in a long name alone', () => {
    expect(splitAtNumber('The Annual General Assembly of the 12 Barangays')).toBeNull();
  });
});
