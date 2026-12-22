/** The birthdays and anniversaries there is gold handwriting for. */
const WORDS: Record<string, string | undefined> = {
  '1': 'one',
  '7': 'seven',
  '18': 'eighteen',
  '30': 'thirty',
  '40': 'forty',
  '50': 'fifty',
  '60': 'sixty',
  '70': 'seventy',
  '80': 'eighty',
  '90': 'ninety',
};

/** An event's number in words, to write over it, or null when it stands alone. */
export function numberWord(digits: string): string | null {
  return WORDS[digits] ?? null;
}
