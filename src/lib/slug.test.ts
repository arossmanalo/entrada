import { describe, expect, it } from 'vitest';
import { isValidSlug, slugify } from './slug';

describe('slugify', () => {
  it('makes a link-safe name', () => {
    expect(slugify('Año Nuevo Party 2027!')).toBe('ano-nuevo-party-2027');
    expect(slugify('  --Hello   World-- ')).toBe('hello-world');
  });

  it('always produces a valid slug or an empty string', () => {
    for (const input of ['x', '!!!', 'a'.repeat(100), 'Ünïcödé — test', `${'ab-'.repeat(30)}end`]) {
      const slug = slugify(input);
      expect(slug === '' || isValidSlug(slug), `${input} -> ${slug}`).toBe(true);
    }
  });
});

describe('isValidSlug', () => {
  it('rejects bad slugs', () => {
    expect(isValidSlug('-a')).toBe(false);
    expect(isValidSlug('a-')).toBe(false);
    expect(isValidSlug('A')).toBe(false);
    expect(isValidSlug('')).toBe(false);
    expect(isValidSlug('ok-slug')).toBe(true);
  });
});
