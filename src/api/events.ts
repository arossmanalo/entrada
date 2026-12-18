import type { EventTheme } from '../lib/theme/eventTheme';
import { supabase, unwrap } from './supabase';
import { parseEvent, type EventRow, type EventStatus } from './types';

export interface EventInput {
  slug: string;
  name: string;
  startsAt: string | null;
  venue: string | null;
  timezone: string;
  status: EventStatus;
  theme: EventTheme;
  logoPath: string | null;
  bannerPath: string | null;
  selfCheckinEnabled: boolean;
  excludePreviousWinners: boolean;
}

function toRow(input: Partial<EventInput>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (input.slug !== undefined) row.slug = input.slug;
  if (input.name !== undefined) row.name = input.name;
  if (input.startsAt !== undefined) row.starts_at = input.startsAt;
  if (input.venue !== undefined) row.venue = input.venue;
  if (input.timezone !== undefined) row.timezone = input.timezone;
  if (input.status !== undefined) row.status = input.status;
  if (input.theme !== undefined) row.theme = input.theme;
  if (input.logoPath !== undefined) row.logo_path = input.logoPath;
  if (input.bannerPath !== undefined) row.banner_path = input.bannerPath;
  if (input.selfCheckinEnabled !== undefined) row.self_checkin_enabled = input.selfCheckinEnabled;
  if (input.excludePreviousWinners !== undefined) row.exclude_previous_winners = input.excludePreviousWinners;
  return row;
}

export async function listEvents(): Promise<EventRow[]> {
  const data = unwrap(await supabase.from('events').select('*').order('starts_at', { ascending: false, nullsFirst: true }));
  return (data ?? []).map(parseEvent);
}

export async function getEvent(id: string): Promise<EventRow> {
  return parseEvent(unwrap(await supabase.from('events').select('*').eq('id', id).single()));
}

export async function createEvent(input: EventInput): Promise<EventRow> {
  return parseEvent(unwrap(await supabase.from('events').insert(toRow(input)).select('*').single()));
}

export async function updateEvent(id: string, patch: Partial<EventInput>): Promise<EventRow> {
  return parseEvent(unwrap(await supabase.from('events').update(toRow(patch)).eq('id', id).select('*').single()));
}

export async function deleteEvent(id: string): Promise<void> {
  unwrap(await supabase.from('events').delete().eq('id', id));
}
