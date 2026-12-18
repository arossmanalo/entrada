import { isMissingSchema } from './errors';
import { arr, bool, num, obj, oneOf, str, strOrNull } from './parse';
import { supabase, unwrap } from './supabase';
import { EVENT_STATUSES, type EventStatus } from './types';

export interface HubPollOption {
  id: string;
  label: string;
}

export interface HubPoll {
  id: string;
  question: string;
  myOptionId: string | null;
  options: HubPollOption[];
}

export const QNA_STATUSES = ['off', 'open', 'closed'] as const;
export type QnaStatus = (typeof QNA_STATUSES)[number];

export interface HubQuestion {
  id: string;
  body: string;
  status: 'pending' | 'approved' | 'answered';
  mine: boolean;
  votes: number;
  iVoted: boolean;
}

export interface HubState {
  firstName: string;
  eventStatus: EventStatus;
  checkedIn: boolean;
  polls: HubPoll[];
  qna: { status: QnaStatus; questions: HubQuestion[] };
}

function parseHubQna(value: unknown): HubState['qna'] {
  // Databases without the Q&A migration (0004) don't send this section.
  if (value === undefined) return { status: 'off', questions: [] };
  const o = obj(value, 'Q&A');
  return {
    status: oneOf(o, 'status', QNA_STATUSES),
    questions: arr(o.questions, 'questions').map((question) => {
      const q = obj(question, 'question');
      return {
        id: str(q, 'id'),
        body: str(q, 'body'),
        status: oneOf(q, 'status', ['pending', 'approved', 'answered'] as const),
        mine: bool(q, 'mine'),
        votes: num(q, 'votes'),
        iVoted: bool(q, 'i_voted'),
      };
    }),
  };
}

export type HubResult = { kind: 'ok'; state: HubState } | { kind: 'unknown-ticket' } | { kind: 'unavailable' };

function parseHubPoll(value: unknown): HubPoll {
  const o = obj(value, 'poll');
  return {
    id: str(o, 'id'),
    question: str(o, 'question'),
    myOptionId: strOrNull(o, 'my_option_id'),
    options: arr(o.options, 'poll options').map((option) => {
      const p = obj(option, 'poll option');
      return { id: str(p, 'id'), label: str(p, 'label') };
    }),
  };
}

/** What this guest can take part in right now. */
export async function getHubState(slug: string, token: string): Promise<HubResult> {
  const result = await supabase.rpc('hub_state', { p_slug: slug, p_token: token });
  if (result.error && isMissingSchema(result.error)) return { kind: 'unavailable' };
  const data: unknown = unwrap(result);
  if (data === null) return { kind: 'unknown-ticket' };
  const o = obj(data, 'hub');
  return {
    kind: 'ok',
    state: {
      firstName: str(o, 'first_name'),
      eventStatus: oneOf(o, 'event_status', EVENT_STATUSES),
      checkedIn: bool(o, 'checked_in'),
      polls: arr(o.polls, 'polls').map(parseHubPoll),
      qna: parseHubQna(o.qna),
    },
  };
}

export async function castVote(slug: string, token: string, optionId: string): Promise<void> {
  unwrap(await supabase.rpc('cast_vote', { p_slug: slug, p_token: token, p_option_id: optionId }));
}

export async function askQuestion(slug: string, token: string, body: string): Promise<void> {
  unwrap(await supabase.rpc('ask_question', { p_slug: slug, p_token: token, p_body: body }));
}

export async function voteQuestion(slug: string, token: string, questionId: string, on: boolean): Promise<void> {
  unwrap(
    await supabase.rpc('vote_question', { p_slug: slug, p_token: token, p_question_id: questionId, p_on: on }),
  );
}

export interface WallPollOption {
  label: string;
  votes: number;
}

export interface WallPoll {
  question: string;
  status: 'open' | 'closed';
  total: number;
  options: WallPollOption[];
}

export interface WallQuestion {
  body: string;
  votes: number;
}

export type WallState =
  | { mode: 'welcome' }
  | { mode: 'poll'; poll: WallPoll }
  | { mode: 'questions'; questions: WallQuestion[] };

/** What the projector shows. A database without the polls migration always shows arrivals. */
export async function getWallState(slug: string): Promise<WallState> {
  const result = await supabase.rpc('public_wall', { p_slug: slug });
  if (result.error && isMissingSchema(result.error)) return { mode: 'welcome' };
  const data: unknown = unwrap(result);
  if (data === null) return { mode: 'welcome' };
  const o = obj(data, 'wall');
  const mode = oneOf(o, 'mode', ['welcome', 'poll', 'questions'] as const);
  if (mode === 'welcome') return { mode: 'welcome' };
  if (mode === 'questions') {
    return {
      mode: 'questions',
      questions: arr(o.questions, 'wall questions').map((question) => {
        const q = obj(question, 'wall question');
        return { body: str(q, 'body'), votes: num(q, 'votes') };
      }),
    };
  }
  const poll = obj(o.poll, 'wall poll');
  return {
    mode: 'poll',
    poll: {
      question: str(poll, 'question'),
      status: oneOf(poll, 'status', ['open', 'closed'] as const),
      total: num(poll, 'total'),
      options: arr(poll.options, 'wall poll options').map((option) => {
        const p = obj(option, 'wall poll option');
        return { label: str(p, 'label'), votes: num(p, 'votes') };
      }),
    },
  };
}
