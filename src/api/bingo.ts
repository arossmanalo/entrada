import { isMissingSchema } from './errors';
import { DataShapeError, arr, num, obj, oneOf, str } from './parse';
import { supabase, unwrap } from './supabase';

export interface BingoGameRow {
  id: string;
  title: string;
  status: 'draft' | 'live' | 'finished';
}

export type BingoGamesResult = { kind: 'ok'; games: BingoGameRow[] } | { kind: 'unavailable' };

export async function loadBingoGames(eventId: string): Promise<BingoGamesResult> {
  const result = await supabase.from('bingo_games').select('id, title, status, created_at').eq('event_id', eventId).order('created_at');
  if (result.error && isMissingSchema(result.error)) return { kind: 'unavailable' };
  return {
    kind: 'ok',
    games: (unwrap(result) ?? []).map((row) => {
      const o = obj(row, 'bingo game');
      return { id: str(o, 'id'), title: str(o, 'title'), status: oneOf(o, 'status', ['draft', 'live', 'finished'] as const) };
    }),
  };
}

export async function createBingoGame(eventId: string, title: string): Promise<void> {
  unwrap(await supabase.from('bingo_games').insert({ event_id: eventId, title }));
}

export async function deleteBingoGame(gameId: string): Promise<void> {
  unwrap(await supabase.from('bingo_games').delete().eq('id', gameId));
}

export async function bingoControl(gameId: string, action: 'start' | 'finish' | 'reset'): Promise<void> {
  unwrap(await supabase.rpc('bingo_control', { p_game_id: gameId, p_action: action }));
}

/** Calls the next number; `expectedCount` is how many the host's screen shows. */
export async function callBingoNumber(gameId: string, expectedCount: number): Promise<number> {
  const value: unknown = unwrap(await supabase.rpc('bingo_call', { p_game_id: gameId, p_expected_count: expectedCount }));
  if (typeof value !== 'number') throw new DataShapeError('called number is not a number');
  return value;
}

export interface BingoHostState {
  called: number[];
  players: number;
  winners: { name: string; claimedAt: string }[];
}

export async function getBingoHostState(gameId: string): Promise<BingoHostState> {
  const o = obj(unwrap(await supabase.rpc('admin_bingo_state', { p_game_id: gameId })), 'bingo state');
  return {
    called: arr(o.called, 'called').map((n) => {
      if (typeof n !== 'number') throw new DataShapeError('called number is not a number');
      return n;
    }),
    players: num(o, 'players'),
    winners: arr(o.winners, 'winners').map((row) => {
      const w = obj(row, 'winner');
      return { name: str(w, 'name'), claimedAt: str(w, 'claimed_at') };
    }),
  };
}
