/**
 * Comparable form of a name: accents stripped, case folded, spacing collapsed.
 * Mirrors `public.normalize_name()` in the database, which is the authority for matching.
 */
export function normalizeName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Tidy spacing for display and storage without changing case or accents. */
export function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim();
}

export function firstName(fullName: string): string {
  return cleanName(fullName).split(' ')[0] ?? '';
}
