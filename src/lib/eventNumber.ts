/** A number standing on its own, so "7-Eleven" and "Q4" don't count. */
const NUMBER = /(?:^|\s)(\d{1,4})(?:st|nd|rd|th)?(?=\s|$)/i;
/** With more words than this on either side, the number is a detail rather than the occasion. */
const MAX_SIDE = 26;

/** The number an event is about ("50" in "Rosalie’s 50th Birthday"), or null when there is none. */
export function eventNumber(name: string): string | null {
  const match = NUMBER.exec(name);
  if (!match) return null;
  const before = name.slice(0, match.index).trim();
  const after = name.slice(match.index + match[0].length).trim();
  if (before.length > MAX_SIDE || after.length > MAX_SIDE) return null;
  return match[1] ?? null;
}
