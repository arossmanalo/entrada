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

/** A draw that has landed and stays on the main screen with its winner. */
export interface LandedDraw {
  id: string;
  /** Its winner has been up long enough for the next draw to begin. */
  seen: boolean;
}

/**
 * The draw that has the main screen: a landed one until its winner has been seen, then the next
 * in the queue, and otherwise the landed one for as long as its prize is the one on screen. A
 * no-show leaves at once. Null when no draw is on, for the prize or its past winner to show.
 */
export function drawOnStage<T extends ScreenDraw & { prizeId: string }>(
  draws: readonly T[],
  queue: readonly T[],
  landed: LandedDraw | null,
  screenPrizeId: string | null,
): T | null {
  const winner = draws.find((draw) => draw.id === landed?.id && draw.status !== 'forfeited') ?? null;
  if (winner && !landed?.seen) return winner;
  return queue[0] ?? (winner?.prizeId === screenPrizeId ? winner : null);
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
 * Everyone else in the room, to spin past before the winner. The order depends only on the
 * draw, so every render of the same reveal shows the same names. Each draw shows as many as it
 * has room for, but gets them all: sized for only some, it could rule the longest names out.
 */
export function seededDecoys(names: readonly string[], winner: string, seed: string): string[] {
  const unique = [...new Set(names.filter((name) => name !== winner && name.trim() !== ''))];
  return unique
    .map((name) => ({ name, order: hash(`${seed}:${name}`) }))
    .sort((a, b) => a.order - b.order)
    .map((entry) => entry.name);
}
