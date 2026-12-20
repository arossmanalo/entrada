import { scatter } from './stableOrder';

/**
 * Splits items into the drift wall's columns. With plenty of items they are dealt out, each
 * appearing once. With only a few, every column gets its own shuffled run of all of them, so
 * no column is one picture repeated and neighbouring tiles rarely match.
 */
export function driftColumns<T>(
  items: readonly T[],
  columns: number,
  minPerColumn: number,
  key: (item: T) => string,
): T[][] {
  if (items.length === 0) return Array.from({ length: columns }, () => []);
  if (items.length >= columns * minPerColumn) {
    const dealt: T[][] = Array.from({ length: columns }, () => []);
    items.forEach((item, index) => dealt[index % columns]?.push(item));
    return dealt;
  }
  return Array.from({ length: columns }, (_, column) => {
    const run: T[] = [];
    let round = 0;
    while (run.length < minPerColumn) {
      let cycle = scatter(items, (item) => `${column}:${round}:${key(item)}`);
      const previous = run.at(-1);
      // Never the same picture twice in a row where one run meets the next.
      if (previous !== undefined && cycle.length > 1 && cycle[0] === previous) {
        cycle = [...cycle.slice(1), ...cycle.slice(0, 1)];
      }
      run.push(...cycle);
      round += 1;
    }
    // The column loops, so its last tile also sits above its first.
    const last = run.length - 1;
    if (items.length > 1 && run[0] === run[last]) {
      const before = run[last - 1];
      const end = run[last];
      if (before !== undefined && end !== undefined) {
        run[last - 1] = end;
        run[last] = before;
      }
    }
    return run;
  });
}
