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

export interface PollRow {
  id: string;
  question: string;
  status: PollStatus;
  sortOrder: number;
  options: PollOptionRow[];
}

export interface PollVoteRow {
  pollId: string;
  optionId: string;
}

export const WALL_MODES = ['welcome', 'poll', 'questions', 'quiz'] as const;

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
    question: str(o, 'question'),
    status: oneOf(o, 'status', POLL_STATUSES),
    sortOrder: num(o, 'sort_order'),
    options,
  };
}

export async function loadPolls(eventId: string): Promise<PollsResult> {
  const [polls, votes, wall] = await Promise.all([
    supabase
      .from('polls')
      .select('id, question, status, sort_order, created_at, poll_options(id, label, sort_order)')
      .eq('event_id', eventId)
      .order('sort_order')
      .order('created_at'),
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
  question: string,
  labels: readonly string[],
  sortOrder: number,
): Promise<void> {
  const created = unwrap(
    await supabase
      .from('polls')
      .insert({ event_id: eventId, question, sort_order: sortOrder })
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
