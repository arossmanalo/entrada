import { arr, num, obj, str, strOrNull } from './parse';
import { fetchAllPages, supabase, unwrap } from './supabase';
import { parseDraw, type DrawRow } from './types';

export async function listDraws(eventId: string): Promise<DrawRow[]> {
  const rows = await fetchAllPages((from, to) =>
    supabase
      .from('draws')
      .select('id, event_id, prize_id, guest_id, animation, drawn_at, status, guests(full_name, group_label)')
      .eq('event_id', eventId)
      .order('drawn_at')
      .range(from, to),
  );
  return rows.map(parseDraw);
}

export interface DrawResult {
  drawId: string;
  guestId: string;
  fullName: string;
  groupLabel: string | null;
  poolSize: number;
  sampleNames: string[];
}

export async function drawWinner(prizeId: string, animation: string): Promise<DrawResult> {
  const data: unknown = unwrap(await supabase.rpc('draw_winner', { p_prize_id: prizeId, p_animation: animation }));
  const o = obj(data, 'draw result');
  return {
    drawId: str(o, 'draw_id'),
    guestId: str(o, 'guest_id'),
    fullName: str(o, 'full_name'),
    groupLabel: strOrNull(o, 'group_label'),
    poolSize: num(o, 'pool_size'),
    sampleNames: arr(o.sample_names, 'sample names').filter((name): name is string => typeof name === 'string'),
  };
}

/**
 * Takes back a draw made by mistake, as if it never happened: the prize is free again and the
 * guest can still win it, which a no-show can't. The main screen drops the draw at once.
 */
export async function cancelDraw(drawId: string): Promise<void> {
  const removed = unwrap(await supabase.from('draws').delete().eq('id', drawId).eq('status', 'won').select('id'));
  if (!removed || removed.length === 0) throw new Error('It was already stopped, claimed or marked a no-show.');
}

export async function forfeitDraw(drawId: string): Promise<void> {
  unwrap(await supabase.rpc('forfeit_draw', { p_draw_id: drawId }));
}

export async function setDrawClaimed(drawId: string, claimed: boolean): Promise<void> {
  unwrap(
    await supabase
      .from('draws')
      .update({ status: claimed ? 'claimed' : 'won' })
      .eq('id', drawId)
      .neq('status', 'forfeited'),
  );
}
