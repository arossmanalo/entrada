import { isMissingSchema } from './errors';
import { screenPatch, type ScreenData, type ScreenTarget } from '../lib/screenChoices';
import { arr, obj, str, strOrNull, type Obj } from './parse';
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
export function showRaffle(eventId: string, prizeId: string): Promise<void> {
  return setMainScreen(eventId, { mode: 'raffle', prizeId });
}

/** Rows of a table that may not exist yet on an older database: none, rather than an error. */
async function rowsOf(table: string, eventId: string, order: string): Promise<Obj[]> {
  const result = await supabase.from(table).select('*').eq('event_id', eventId).order(order);
  if (result.error && isMissingSchema(result.error)) return [];
  return arr(unwrap(result), table).map((row) => obj(row, table));
}

function textOr(o: Obj, key: string, fallback: string): string {
  const value = o[key];
  return typeof value === 'string' ? value : fallback;
}

/** Everything the main screen control needs: what can be shown and what is on now. */
export async function loadScreenData(eventId: string): Promise<ScreenData> {
  const [eventResult, polls, quizzes, trivias, games, splits, prizes] = await Promise.all([
    // `*` so a column a newer migration adds is simply absent on an older database.
    supabase.from('events').select('*').eq('id', eventId).single(),
    rowsOf('polls', eventId, 'sort_order'),
    rowsOf('quizzes', eventId, 'created_at'),
    rowsOf('trivias', eventId, 'created_at'),
    rowsOf('bingo_games', eventId, 'created_at'),
    rowsOf('team_splits', eventId, 'created_at'),
    rowsOf('prizes', eventId, 'sort_order'),
  ]);
  const event = obj(unwrap(eventResult), 'event');
  // The game the screen shows: the live one, else the last one played.
  const bingo = games.find((game) => game.status === 'live') ?? games.filter((game) => game.status === 'finished').at(-1);
  return {
    now: {
      mode: str(event, 'wall_mode'),
      pollId: strOrNull(event, 'wall_poll_id'),
      quizId: strOrNull(event, 'wall_quiz_id'),
      triviaId: strOrNull(event, 'wall_trivia_id'),
      splitId: strOrNull(event, 'wall_split_id'),
      prizeId: strOrNull(event, 'wall_prize_id'),
    },
    qnaOn: textOr(event, 'qna_status', 'off') !== 'off',
    photosOn: textOr(event, 'photos_status', 'off') === 'open',
    polls: polls.map((poll) => ({
      id: str(poll, 'id'),
      question: str(poll, 'question'),
      kind: poll.kind === 'award' ? 'award' : 'poll',
      status: str(poll, 'status'),
    })),
    quizzes: quizzes.map((quiz) => ({ id: str(quiz, 'id'), title: str(quiz, 'title'), status: str(quiz, 'status') })),
    trivias: trivias.map((trivia) => ({ id: str(trivia, 'id'), title: str(trivia, 'title'), status: str(trivia, 'status') })),
    bingo: bingo ? { title: str(bingo, 'title'), status: str(bingo, 'status') } : null,
    splits: splits.map((split) => ({ id: str(split, 'id'), name: str(split, 'name') })),
    prizes: prizes.map((prize) => ({ id: str(prize, 'id'), name: str(prize, 'name') })),
  };
}

/** Puts `target` on the main screen. */
export async function setMainScreen(eventId: string, target: ScreenTarget): Promise<void> {
  const result = await supabase.from('events').update(screenPatch(target)).eq('id', eventId);
  if (target.mode === 'raffle' && result.error && (isMissingSchema(result.error) || result.error.code === '23514')) {
    throw new Error(NEEDS_MIGRATION);
  }
  unwrap(result);
}
