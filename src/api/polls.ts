import { isMissingSchema } from './errors';
import { arr, num, obj, oneOf, str } from './parse';
import { supabase, unwrap } from './supabase';

export const POLL_STATUSES = ['draft', 'open', 'closed'] as const;
export type PollStatus = (typeof POLL_STATUSES)[number];

export interface PollOptionRow {
  id: string;
  label: string;
  sortOrder: number;
}

export const POLL_KINDS = ['poll', 'award'] as const;
export type PollKind = (typeof POLL_KINDS)[number];

export interface PollRow {
  id: string;
  kind: PollKind;
  revealedAt: string | null;
  question: string;
  status: PollStatus;
  sortOrder: number;
  options: PollOptionRow[];
}

export interface PollVoteRow {
  pollId: string;
  optionId: string;
}

export const WALL_MODES = [
  'welcome',
  'poll',
  'questions',
  'quiz',
  'trivia',
  'bingo',
  'teams',
  'pick',
  'timer',
  'photos',
  'raffle',
] as const;

/** What the wall is showing, in words, for the admin screens. */
export const WALL_MODE_TEXT: Record<(typeof WALL_MODES)[number], string> = {
  welcome: 'the arrivals',
  poll: 'a poll',
  questions: 'the top questions',
  quiz: 'the quiz',
  trivia: 'the trivia',
  bingo: 'bingo',
  teams: 'the teams',
  pick: 'the picker',
  timer: 'the timer',
  photos: 'the photo wall',
  raffle: 'the raffle',
};

export interface WallSetting {
  mode: (typeof WALL_MODES)[number];
  pollId: string | null;
}

export interface PollsData {
  polls: PollRow[];
  votes: PollVoteRow[];
  wall: WallSetting;
}

/** `unavailable` when the database hasn't had the polls migration (0003) run yet. */
export type PollsResult = { kind: 'ok'; data: PollsData } | { kind: 'unavailable' };

function parsePoll(value: unknown): PollRow {
  const o = obj(value, 'poll');
  const options = arr(o.poll_options, 'poll options').map((option) => {
    const p = obj(option, 'poll option');
    return { id: str(p, 'id'), label: str(p, 'label'), sortOrder: num(p, 'sort_order') };
  });
  options.sort((a, b) => a.sortOrder - b.sortOrder);
  return {
    id: str(o, 'id'),
    // Rows from before the awards migration (0006) have no kind and are all polls.
    kind: o.kind === undefined ? 'poll' : oneOf(o, 'kind', POLL_KINDS),
    revealedAt: typeof o.revealed_at === 'string' ? o.revealed_at : null,
    question: str(o, 'question'),
    status: oneOf(o, 'status', POLL_STATUSES),
    sortOrder: num(o, 'sort_order'),
    options,
  };
}

const POLL_COLUMNS = 'id, question, status, sort_order, created_at, poll_options(id, label, sort_order)';

/** Polls of one kind. Awards need migration 0006; plain polls also load from a database without it. */
async function selectPolls(eventId: string, kind: PollKind) {
  const withKind = await supabase
    .from('polls')
    .select(`kind, revealed_at, ${POLL_COLUMNS}`)
    .eq('event_id', eventId)
    .eq('kind', kind)
    .order('sort_order')
    .order('created_at');
  if (!withKind.error || !isMissingSchema(withKind.error) || kind === 'award') return withKind;
  return supabase.from('polls').select(POLL_COLUMNS).eq('event_id', eventId).order('sort_order').order('created_at');
}

export async function loadPolls(eventId: string, kind: PollKind): Promise<PollsResult> {
  const [polls, votes, wall] = await Promise.all([
    selectPolls(eventId, kind),
    supabase.from('poll_votes').select('poll_id, option_id').eq('event_id', eventId),
    supabase.from('events').select('wall_mode, wall_poll_id').eq('id', eventId).single(),
  ]);
  if ([polls.error, votes.error, wall.error].some((error) => error && isMissingSchema(error))) {
    return { kind: 'unavailable' };
  }
  const wallRow = obj(unwrap(wall), 'wall setting');
  const data: PollsData = {
    polls: (unwrap(polls) ?? []).map(parsePoll),
    votes: (unwrap(votes) ?? []).map((row) => {
      const o = obj(row, 'vote');
      return { pollId: str(o, 'poll_id'), optionId: str(o, 'option_id') };
    }),
    wall: {
      mode: oneOf(wallRow, 'wall_mode', WALL_MODES),
      pollId: typeof wallRow.wall_poll_id === 'string' ? wallRow.wall_poll_id : null,
    },
  };
  return { kind: 'ok', data };
}

async function insertOptions(pollId: string, labels: readonly string[]): Promise<void> {
  const rows = labels.map((label, index) => ({ poll_id: pollId, label, sort_order: index }));
  unwrap(await supabase.from('poll_options').insert(rows));
}

export async function createPoll(
  eventId: string,
  kind: PollKind,
  question: string,
  labels: readonly string[],
  sortOrder: number,
): Promise<void> {
  // Plain polls leave `kind` to its default so they still save on a database without 0006.
  const row: Record<string, unknown> = { event_id: eventId, question, sort_order: sortOrder };
  if (kind === 'award') row.kind = kind;
  const created = unwrap(
    await supabase
      .from('polls')
      .insert(row)
      .select('id')
      .single(),
  );
  const pollId = str(obj(created, 'poll'), 'id');
  try {
    await insertOptions(pollId, labels);
  } catch (optionsError: unknown) {
    // A poll without answers would be useless; remove it and report the original failure.
    await supabase.from('polls').delete().eq('id', pollId);
    throw optionsError;
  }
}

/** Only for polls nobody has voted on (drafts): replaces the question and every answer. */
export async function rewritePoll(pollId: string, question: string, labels: readonly string[]): Promise<void> {
  unwrap(await supabase.from('polls').update({ question }).eq('id', pollId));
  unwrap(await supabase.from('poll_options').delete().eq('poll_id', pollId));
  await insertOptions(pollId, labels);
}

export async function setPollStatus(pollId: string, status: PollStatus): Promise<void> {
  unwrap(await supabase.from('polls').update({ status }).eq('id', pollId));
}

/**
 * Closes voting, stamps the reveal and puts the award on the wall, where the winner animates
 * in with `animation` (an animation id or 'shuffle').
 */
export async function revealAward(pollId: string, animation: string): Promise<void> {
  const result = await supabase.rpc('reveal_award', { p_poll_id: pollId, p_animation: animation });
  // Before migration 0015 the function takes no animation and the wall picks one itself.
  if (result.error && isMissingSchema(result.error)) {
    unwrap(await supabase.rpc('reveal_award', { p_poll_id: pollId }));
    return;
  }
  unwrap(result);
}

export async function deletePoll(pollId: string): Promise<void> {
  unwrap(await supabase.from('polls').delete().eq('id', pollId));
}

export async function setWall(eventId: string, setting: WallSetting): Promise<void> {
  unwrap(
    await supabase
      .from('events')
      .update({ wall_mode: setting.mode, wall_poll_id: setting.pollId })
      .eq('id', eventId),
  );
}
