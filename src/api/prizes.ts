import { isMissingSchema } from './errors';
import { supabase, unwrap } from './supabase';
import { parsePrize, type PrizeRow } from './types';

export interface PrizeInput {
  name: string;
  description: string | null;
  quantity: number;
  groupLabel: string | null;
  animation: string;
  /** Left out while it's unchanged, so prizes still save before migration 0019. */
  drawSeconds?: number;
  imagePath: string | null;
  /** Left out for prizes without a quiz limit, so they still save before migration 0013. */
  quizId?: string | null;
  quizTop?: number | null;
}

function toRow(input: Partial<PrizeInput>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (input.name !== undefined) row.name = input.name;
  if (input.description !== undefined) row.description = input.description;
  if (input.quantity !== undefined) row.quantity = input.quantity;
  if (input.groupLabel !== undefined) row.group_label = input.groupLabel;
  if (input.animation !== undefined) row.animation = input.animation;
  if (input.drawSeconds !== undefined) row.draw_seconds = input.drawSeconds;
  if (input.imagePath !== undefined) row.image_path = input.imagePath;
  if (input.quizId !== undefined) row.quiz_id = input.quizId;
  if (input.quizTop !== undefined) row.quiz_top = input.quizTop;
  return row;
}

/** Says which migration to run when the database can't hold a draw length yet. */
function checkDrawLength(error: unknown, input: Partial<PrizeInput>): void {
  if (input.drawSeconds !== undefined && isMissingSchema(error)) {
    throw new Error('Run migration 0019 in Supabase to change how long a draw takes.');
  }
}

export async function listPrizes(eventId: string): Promise<PrizeRow[]> {
  const data = unwrap(
    await supabase.from('prizes').select('*').eq('event_id', eventId).order('sort_order').order('created_at'),
  );
  return (data ?? []).map(parsePrize);
}

export async function createPrize(eventId: string, input: PrizeInput, sortOrder: number): Promise<PrizeRow> {
  const row = { ...toRow(input), event_id: eventId, sort_order: sortOrder };
  const result = await supabase.from('prizes').insert(row).select('*').single();
  checkDrawLength(result.error, input);
  return parsePrize(unwrap(result));
}

export async function updatePrize(id: string, patch: Partial<PrizeInput>): Promise<void> {
  const result = await supabase.from('prizes').update(toRow(patch)).eq('id', id);
  checkDrawLength(result.error, patch);
  unwrap(result);
}

export async function deletePrize(id: string): Promise<void> {
  unwrap(await supabase.from('prizes').delete().eq('id', id));
}

/** Write a new order for the whole list (small lists only: one request per prize). */
export async function reorderPrizes(orderedIds: readonly string[]): Promise<void> {
  await Promise.all(
    orderedIds.map(async (id, index) => unwrap(await supabase.from('prizes').update({ sort_order: index }).eq('id', id))),
  );
}
