/** Splits text into exactly `count` lines (fewer if it has fewer words) of about equal length. */
export function balanceLines(text: string, count: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = Math.min(Math.max(1, count), words.length);

  // best[n][i]: the least uneven way to set the first i words on n lines.
  type Break = { cost: number; from: number };
  const best: Break[][] = [[{ cost: 0, from: 0 }]];
  for (let n = 1; n <= lines; n++) {
    const row: Break[] = [];
    for (let end = n; end <= words.length; end++) {
      let choice: Break = { cost: Infinity, from: n - 1 };
      for (let from = n - 1; from < end; from++) {
        const before = best[n - 1]?.[from]?.cost ?? Infinity;
        const cost = before + words.slice(from, end).join(' ').length ** 2;
        if (cost < choice.cost) choice = { cost, from };
      }
      row[end] = choice;
    }
    best.push(row);
  }

  const result: string[] = [];
  let end = words.length;
  for (let n = lines; n > 0; n--) {
    const from = best[n]?.[end]?.from ?? 0;
    result.unshift(words.slice(from, end).join(' '));
    end = from;
  }
  return result;
}

/** A letter is about this wide, and a line about this tall, against the type size. */
const LETTER_WIDTH = 0.52;
const LINE_HEIGHT = 1.02;

/**
 * The line breaks that let text be set largest in a box `aspect` times as wide as it is tall.
 * The size itself is measured afterwards, so the letter width only has to be about right.
 */
export function linesForBox(text: string, aspect: number, maxLines: number): string[] {
  let chosen: string[] = [];
  let largest = 0;
  for (let count = 1; count <= maxLines; count++) {
    const lines = balanceLines(text, count);
    if (lines.length < count) break;
    const longest = Math.max(...lines.map((line) => line.length));
    const size = Math.min(aspect / (longest * LETTER_WIDTH), 1 / (count * LINE_HEIGHT));
    if (size > largest) {
      largest = size;
      chosen = lines;
    }
  }
  return chosen;
}
