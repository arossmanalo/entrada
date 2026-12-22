import { describe, expect, it } from 'vitest';
import { eventNumber, splitAtNumber } from './eventNumber';

describe('eventNumber', () => {
  it('finds the number, without its ending, wherever it stands', () => {
    expect(eventNumber('Rosalie’s 50th Birthday')).toBe('50');
    expect(eventNumber('Year-End Party 2026')).toBe('2026');
    expect(eventNumber('25 Years of Marriage')).toBe('25');
  });

  it('leaves names without a number of their own alone', () => {
    for (const name of ['Company Night', '7-Eleven Party', 'Q4 Kickoff', '']) expect(eventNumber(name), name).toBeNull();
  });

  it('leaves a number buried in a long name alone', () => {
    expect(eventNumber('The Annual General Assembly of the 12 Barangays')).toBeNull();
  });
});

describe('splitAtNumber', () => {
  it('keeps the words on either side, without the number’s ending', () => {
    expect(splitAtNumber('Rosalie’s 50th Birthday')).toEqual({ number: '50', before: 'Rosalie’s', after: 'Birthday' });
    expect(splitAtNumber('25 Years of Marriage')).toEqual({ number: '25', before: '', after: 'Years of Marriage' });
    expect(splitAtNumber('Company Night')).toBeNull();
  });
});
