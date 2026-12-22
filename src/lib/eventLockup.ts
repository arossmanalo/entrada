/** An event name built around its number: "Rosalie’s", "50" + "th", "Birthday". */
export interface EventLockup {
  before: string;
  number: string;
  suffix: string;
  after: string;
}

/** A number standing on its own, so "7-Eleven" and "Q4" don't count. */
const NUMBER = /(?:^|\s)(\d{1,4})(st|nd|rd|th)?(?=\s|$)/i;
/** Words longer than this around the number would shrink it to nothing special. */
const MAX_SIDE = 26;

/** Finds the number to set huge on the title card, or null when the name has none to lead with. */
export function eventLockup(name: string): EventLockup | null {
  const match = NUMBER.exec(name);
  const number = match?.[1];
  if (!match || !number) return null;
  const before = name.slice(0, match.index).trim();
  const after = name.slice(match.index + match[0].length).trim();
  if (before.length > MAX_SIDE || after.length > MAX_SIDE) return null;
  return { before, number, suffix: match[2] ?? '', after };
}
