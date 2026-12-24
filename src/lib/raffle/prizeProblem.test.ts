import { describe, expect, it } from 'vitest';
import { prizeProblem } from './prizeProblem';

describe('prizeProblem', () => {
  it('accepts a named prize with 1 to 1000 to give away', () => {
    expect(prizeProblem('55-inch TV', '1')).toBeNull();
    expect(prizeProblem('Mugs', '1000')).toBeNull();
  });

  it('asks for a name', () => {
    expect(prizeProblem('  ', '1')).toMatch(/name/);
  });

  it('refuses any other quantity', () => {
    for (const quantity of ['', '0', '-1', '1.5', '1001', 'two']) {
      expect(prizeProblem('Mugs', quantity)).toMatch(/whole number/);
    }
  });
});
