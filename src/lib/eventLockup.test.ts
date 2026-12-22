import { describe, expect, it } from 'vitest';
import { eventLockup } from './eventLockup';

describe('eventLockup', () => {
  it('sets the name around its number', () => {
    expect(eventLockup('Rosalie’s 50th Birthday')).toEqual({
      before: 'Rosalie’s',
      number: '50',
      suffix: 'th',
      after: 'Birthday',
    });
  });

  it('takes a number at either end', () => {
    expect(eventLockup('Year-End Party 2026')).toEqual({ before: 'Year-End Party', number: '2026', suffix: '', after: '' });
    expect(eventLockup('25 Years of Marriage')).toEqual({ before: '', number: '25', suffix: '', after: 'Years of Marriage' });
  });

  it('leaves names without a number of their own alone', () => {
    for (const name of ['Company Night', '7-Eleven Party', 'Q4 Kickoff', '']) expect(eventLockup(name), name).toBeNull();
  });

  it('leaves a number buried in a long name alone', () => {
    expect(eventLockup('The Annual General Assembly of the 12 Barangays')).toBeNull();
  });
});
