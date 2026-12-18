import { describe, expect, it } from 'vitest';
import { cleanName, firstName, normalizeName } from './normalize';

describe('normalizeName', () => {
  it('folds case, accents and spacing', () => {
    expect(normalizeName('  José   PEÑA ')).toBe('jose pena');
    expect(normalizeName('Maria\tClara')).toBe('maria clara');
  });

  it('keeps different names different', () => {
    expect(normalizeName('Ana Cruz')).not.toBe(normalizeName('Ana Cruzz'));
  });

  it('handles empty input', () => {
    expect(normalizeName('   ')).toBe('');
  });
});

describe('cleanName / firstName', () => {
  it('collapses spacing but keeps case', () => {
    expect(cleanName('  Juan   Dela Cruz ')).toBe('Juan Dela Cruz');
  });

  it('takes the first word', () => {
    expect(firstName('  Juan Dela Cruz')).toBe('Juan');
    expect(firstName('')).toBe('');
  });
});
