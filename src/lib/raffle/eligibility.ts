export type DrawStatus = 'won' | 'claimed' | 'forfeited';

export interface CheckedInGuest {
  id: string;
  groupLabel: string | null;
}

export interface DrawRecord {
  guestId: string;
  prizeId: string;
  status: DrawStatus;
}

export interface EligibilityOptions {
  excludePreviousWinners: boolean;
  /** Only guests in this group; null or empty means everyone. */
  groupLabel?: string | null;
  /** The prize being drawn: guests forfeited for it (no-shows) are not drawn for it again. */
  prizeId?: string;
  /** Only these guests (a quiz's top players); null or missing means no such limit. */
  onlyIds?: ReadonlySet<string> | null;
}

/** A draw counts against a prize and a guest unless it was forfeited (no-show redraw). */
export function isActiveDraw(draw: DrawRecord): boolean {
  return draw.status !== 'forfeited';
}

/**
 * Guests who can win the next draw. Mirrors `public.draw_winner()`, which is the authority;
 * this copy only drives the "N eligible" counter on the stage.
 */
export function eligibleGuestIds(
  guests: readonly CheckedInGuest[],
  draws: readonly DrawRecord[],
  options: EligibilityOptions,
): string[] {
  const winners = new Set(draws.filter(isActiveDraw).map((draw) => draw.guestId));
  const forfeitedForPrize = new Set(
    draws.filter((draw) => draw.status === 'forfeited' && draw.prizeId === options.prizeId).map((d) => d.guestId),
  );
  const group = options.groupLabel?.trim() || null;
  return guests
    .filter((guest) => group === null || guest.groupLabel === group)
    .filter((guest) => !options.onlyIds || options.onlyIds.has(guest.id))
    .filter((guest) => !forfeitedForPrize.has(guest.id))
    .filter((guest) => !options.excludePreviousWinners || !winners.has(guest.id))
    .map((guest) => guest.id);
}

export function prizeRemaining(quantity: number, prizeId: string, draws: readonly DrawRecord[]): number {
  const used = draws.filter((draw) => draw.prizeId === prizeId && isActiveDraw(draw)).length;
  return Math.max(0, quantity - used);
}
