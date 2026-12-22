/** One digit of the event's number, standing on the stage floor. */
export interface Numeral {
  x: number;
  z: number;
  turn: number;
}

export interface NumeralRow {
  /** Height of the digits. */
  size: number;
  /** Half the width of the whole row. */
  reach: number;
  digits: Numeral[];
}

/** Tall for a birthday, smaller for a year, so the row always leaves the sun showing. */
const SIZES = [2.9, 2.75, 2.45, 2.05];
/** The air between two digits, in cap heights. */
const GAP = 0.05;
/** The first digit stands forward turned one way, the last stands back turned the other. */
const FIRST = { z: 0.1, turn: 0.26 };
const LAST = { z: -0.35, turn: -0.16 };

/** Stands up to four digits in a row on the stage, given their widths in cap heights. */
export function standNumerals(widths: readonly number[]): NumeralRow {
  const size = SIZES[widths.length - 1] ?? 2.05;
  const total = widths.reduce((sum, width) => sum + width, 0) + GAP * Math.max(0, widths.length - 1);
  let left = -total / 2;
  const digits = widths.map((width, index) => {
    const x = (left + width / 2) * size;
    left += width + GAP;
    const along = widths.length > 1 ? index / (widths.length - 1) : 0.5;
    return {
      x,
      z: FIRST.z + (LAST.z - FIRST.z) * along,
      turn: FIRST.turn + (LAST.turn - FIRST.turn) * along,
    };
  });
  return { size, reach: (total / 2) * size, digits };
}
