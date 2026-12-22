/** The room the teams share on the main screen's card, in hundredths of the screen's width. */
const WIDTH = 82;
const HEIGHT = 33;
const GAP = 2.5;
const LARGEST = 3;
const SMALLEST = 0.9;

const LETTER_WIDTH = 0.56;
const LINE_HEIGHT = 1.25;
/** The team's own heading and the space under it, in lines. */
const HEADING_LINES = 2;

/**
 * The largest type, in hundredths of the screen's width, at which every team fits on the card
 * with long names wrapping. The very largest splits stop at the smallest size still legible.
 */
export function teamNameSize(teams: readonly (readonly string[])[], columns: number): number {
  const columnWidth = (WIDTH - GAP * (columns - 1)) / columns;
  for (let size = LARGEST; size > SMALLEST; size -= 0.1) {
    const fits = columnWidth / (size * LETTER_WIDTH);
    const wordsFit = teams.flat().every((name) => name.split(' ').every((word) => word.length <= fits));
    let height = 0;
    for (let start = 0; start < teams.length; start += columns) {
      const lines = teams
        .slice(start, start + columns)
        .map((team) => team.reduce((sum, name) => sum + Math.ceil(name.length / fits), HEADING_LINES));
      height += Math.max(...lines) * LINE_HEIGHT * size + (start > 0 ? GAP : 0);
    }
    if (wordsFit && height <= HEIGHT) return Math.round(size * 10) / 10;
  }
  return SMALLEST;
}
