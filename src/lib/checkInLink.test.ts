import { describe, expect, it } from 'vitest';
import { checkInUrl } from './checkInLink';

describe('check-in links', () => {
  it('carries the check-in code when the event has one', () => {
    expect(checkInUrl('https://entrada.app', 'gala', 'ab12')).toBe('https://entrada.app/e/gala?k=ab12');
  });

  it('falls back to the plain link before the code exists', () => {
    expect(checkInUrl('https://entrada.app', 'gala', null)).toBe('https://entrada.app/e/gala');
  });
});
