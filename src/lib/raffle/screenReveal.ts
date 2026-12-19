/** The parts of a draw the main screen needs to decide what to play. */
export interface ScreenDraw {
  id: string;
  drawnAt: string;
  status: 'won' | 'claimed' | 'forfeited';
}

/**
 * Draws the main screen still has to play, oldest first: made after the screen opened
 * (`baseline` holds what it found then), not played yet, and not already a no-show.
 */
export function pendingReveals<T extends ScreenDraw>(
  draws: readonly T[],
  baseline: ReadonlySet<string>,
  played: ReadonlySet<string>,
): T[] {
  return draws
    .filter((draw) => !baseline.has(draw.id) && !played.has(draw.id) && draw.status !== 'forfeited')
    .sort((a, b) => a.drawnAt.localeCompare(b.drawnAt));
}

function hash(text: string): number {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

/**
 * Up to `count` other names to spin past before the winner. The order depends only on the
 * draw, so every render of the same reveal shows the same names.
 */
export function seededDecoys(names: readonly string[], winner: string, seed: string, count: number): string[] {
  const unique = [...new Set(names.filter((name) => name !== winner && name.trim() !== ''))];
  return unique
    .map((name) => ({ name, order: hash(`${seed}:${name}`) }))
    .sort((a, b) => a.order - b.order)
    .slice(0, count)
    .map((entry) => entry.name);
}
