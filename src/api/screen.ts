import { isMissingSchema } from './errors';
import { obj, strOrNull } from './parse';
import { supabase, unwrap } from './supabase';

/**
 * Which prize the main screen's raffle shows (null when the host hasn't picked one) and
 * whether the screen is on the raffle at all.
 */
export type ScreenPrizeResult = { kind: 'ok'; prizeId: string | null; raffleOnScreen: boolean } | { kind: 'unavailable' };

const NEEDS_MIGRATION = 'Run migration 0017 in Supabase to show the raffle on the main screen.';

export async function getScreenPrize(eventId: string): Promise<ScreenPrizeResult> {
  const result = await supabase.from('events').select('wall_mode, wall_prize_id').eq('id', eventId).single();
  if (result.error && isMissingSchema(result.error)) return { kind: 'unavailable' };
  const row = obj(unwrap(result), 'event');
  return { kind: 'ok', prizeId: strOrNull(row, 'wall_prize_id'), raffleOnScreen: row.wall_mode === 'raffle' };
}

/** Puts the raffle on the main screen, on this prize. */
export async function showRaffle(eventId: string, prizeId: string): Promise<void> {
  const result = await supabase
    .from('events')
    .update({ wall_mode: 'raffle', wall_prize_id: prizeId })
    .eq('id', eventId);
  // Before 0017 the column is missing and the wall mode check refuses 'raffle' (23514).
  if (result.error && (isMissingSchema(result.error) || result.error.code === '23514')) {
    throw new Error(NEEDS_MIGRATION);
  }
  unwrap(result);
}
