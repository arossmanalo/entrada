/** A number standing on its own, so "7-Eleven" and "Q4" don't count. */
const NUMBER = /(?:^|\s)(\d{1,4})(st|nd|rd|th)?(?=\s|$)/i;
/** With more words than this on either side, the number is a detail rather than the occasion. */
const MAX_SIDE = 26;

interface NumberedName {
  number: string;
  /** "th" in "50th"; empty for a number without an ending, as in "Party 2026". */
  ending: string;
  /** What the name says on either side of the number; either can be empty. */
  before: string;
  after: string;
}

/** An event's name taken apart at the number it is about, or null when there is none. */
export function splitAtNumber(name: string): NumberedName | null {
  const match = NUMBER.exec(name);
  if (!match) return null;
  const before = name.slice(0, match.index).trim();
  const after = name.slice(match.index + match[0].length).trim();
  if (before.length > MAX_SIDE || after.length > MAX_SIDE) return null;
  if (match[1] === undefined) return null;
  return { number: match[1], ending: match[2]?.toLowerCase() ?? '', before, after };
}
