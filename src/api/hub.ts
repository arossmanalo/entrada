import { isMissingSchema } from './errors';
import { EXTRA_WALL_MODES, parseWallExtra, type WallExtra } from './extras';
import { numOrNull, textList } from './quiz';
import { DataShapeError, arr, bool, num, obj, oneOf, str, strOrNull } from './parse';
import { supabase, unwrap } from './supabase';
import { parseWallTrivia, type WallTrivia } from './trivia';
import { EVENT_STATUSES, type EventStatus } from './types';

export interface HubPollOption {
  id: string;
  label: string;
}

export interface HubPoll {
  id: string;
  kind: 'poll' | 'award';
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
    kind: o.kind === undefined ? 'poll' : oneOf(o, 'kind', ['poll', 'award'] as const),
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

export interface HubQuizLive {
  kind: 'live';
  id: string;
  title: string;
  total: number;
  index: number;
  phase: 'question' | 'reveal';
  questionId: string;
  prompt: string;
  choices: string[];
  secondsLeft: number | null;
  myChoice: number | null;
  correctIndex: number | null;
  myPoints: number | null;
  myScore: number;
  myRank: number | null;
  players: number;
}

export interface HubQuizFinished {
  kind: 'finished';
  id: string;
  title: string;
  myScore: number;
  myRank: number | null;
  players: number;
}

export type HubQuiz = HubQuizLive | HubQuizFinished;

/** The quiz this guest can play, or null when none is running (or the database has no quiz yet). */
export async function getHubQuiz(slug: string, token: string): Promise<HubQuiz | null> {
  const result = await supabase.rpc('hub_quiz', { p_slug: slug, p_token: token });
  if (result.error && isMissingSchema(result.error)) return null;
  const data: unknown = unwrap(result);
  if (data === null) return null;
  const o = obj(data, 'quiz');
  if (oneOf(o, 'status', ['live', 'finished'] as const) === 'finished') {
    return {
      kind: 'finished',
      id: str(o, 'id'),
      title: str(o, 'title'),
      myScore: num(o, 'my_score'),
      myRank: numOrNull(o, 'my_rank'),
      players: num(o, 'players'),
    };
  }
  return {
    kind: 'live',
    id: str(o, 'id'),
    title: str(o, 'title'),
    total: num(o, 'total'),
    index: num(o, 'index'),
    phase: oneOf(o, 'phase', ['question', 'reveal'] as const),
    questionId: str(o, 'question_id'),
    prompt: str(o, 'prompt'),
    choices: textList(o.choices, 'choices'),
    secondsLeft: numOrNull(o, 'seconds_left'),
    myChoice: numOrNull(o, 'my_choice'),
    correctIndex: numOrNull(o, 'correct_index'),
    myPoints: numOrNull(o, 'my_points'),
    myScore: num(o, 'my_score'),
    myRank: numOrNull(o, 'my_rank'),
    players: num(o, 'players'),
  };
}

export async function answerQuiz(slug: string, token: string, questionId: string, choice: number): Promise<void> {
  unwrap(
    await supabase.rpc('answer_quiz', { p_slug: slug, p_token: token, p_question_id: questionId, p_choice: choice }),
  );
}

export interface WallPollOption {
  label: string;
  /** Null for an award until its winner is revealed. */
  votes: number | null;
}

export interface WallPoll {
  kind: 'poll' | 'award';
  question: string;
  status: 'open' | 'closed';
  revealedAt: string | null;
  /** The animation the host chose for an award reveal, or 'shuffle'. */
  revealAnimation: string;
  total: number;
  options: WallPollOption[];
  /** For a revealed award: every option tied for most votes. */
  winners: string[] | null;
}

export interface WallQuestion {
  body: string;
  votes: number;
}

export type WallQuiz =
  | {
      kind: 'live';
      title: string;
      total: number;
      index: number;
      phase: 'question' | 'reveal';
      prompt: string;
      choices: string[];
      secondsLeft: number | null;
      answers: number;
      counts: number[] | null;
      correctIndex: number | null;
    }
  | { kind: 'finished'; title: string; leaderboard: { name: string; score: number; rank: number }[] };

export type WallState =
  | { mode: 'extra'; extra: WallExtra }
  | { mode: 'welcome' }
  | { mode: 'poll'; poll: WallPoll }
  | { mode: 'questions'; questions: WallQuestion[] }
  | { mode: 'quiz'; quiz: WallQuiz }
  | { mode: 'trivia'; trivia: WallTrivia }
  | { mode: 'raffle' };

function parseWallQuiz(value: unknown): WallQuiz {
  const o = obj(value, 'wall quiz');
  if (oneOf(o, 'status', ['live', 'finished'] as const) === 'finished') {
    return {
      kind: 'finished',
      title: str(o, 'title'),
      leaderboard: arr(o.leaderboard, 'leaderboard').map((row) => {
        const r = obj(row, 'leaderboard row');
        return { name: str(r, 'name'), score: num(r, 'score'), rank: num(r, 'rank') };
      }),
    };
  }
  return {
    kind: 'live',
    title: str(o, 'title'),
    total: num(o, 'total'),
    index: num(o, 'index'),
    phase: oneOf(o, 'phase', ['question', 'reveal'] as const),
    prompt: str(o, 'prompt'),
    choices: textList(o.choices, 'choices'),
    secondsLeft: numOrNull(o, 'seconds_left'),
    answers: num(o, 'answers'),
    counts:
      o.counts === null || o.counts === undefined
        ? null
        : arr(o.counts, 'answer counts').map((count) => {
            if (typeof count !== 'number') throw new DataShapeError('answer count is not a number');
            return count;
          }),
    correctIndex: numOrNull(o, 'correct_index'),
  };
}

/** What the projector shows. A database without the polls migration always shows arrivals. */
export async function getWallState(slug: string): Promise<WallState> {
  const result = await supabase.rpc('public_wall', { p_slug: slug });
  if (result.error && isMissingSchema(result.error)) return { mode: 'welcome' };
  const data: unknown = unwrap(result);
  if (data === null) return { mode: 'welcome' };
  const o = obj(data, 'wall');
  const mode = oneOf(o, 'mode', ['welcome', 'poll', 'questions', 'quiz', 'trivia', 'raffle', ...EXTRA_WALL_MODES] as const);
  if (mode === 'welcome') return { mode: 'welcome' };
  if (mode === 'raffle') return { mode: 'raffle' };
  if (mode === 'bingo' || mode === 'teams' || mode === 'pick' || mode === 'timer' || mode === 'photos') {
    return { mode: 'extra', extra: parseWallExtra(mode, o.extra) };
  }
  if (mode === 'quiz') return { mode: 'quiz', quiz: parseWallQuiz(o.quiz) };
  if (mode === 'trivia') return { mode: 'trivia', trivia: parseWallTrivia(o.trivia) };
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
      kind: poll.kind === undefined ? 'poll' : oneOf(poll, 'kind', ['poll', 'award'] as const),
      question: str(poll, 'question'),
      status: oneOf(poll, 'status', ['open', 'closed'] as const),
      revealedAt: typeof poll.revealed_at === 'string' ? poll.revealed_at : null,
      revealAnimation: typeof poll.reveal_animation === 'string' ? poll.reveal_animation : 'shuffle',
      total: num(poll, 'total'),
      options: arr(poll.options, 'wall poll options').map((option) => {
        const p = obj(option, 'wall poll option');
        return { label: str(p, 'label'), votes: numOrNull(p, 'votes') };
      }),
      winners: poll.winners === null || poll.winners === undefined ? null : textList(poll.winners, 'winners'),
    },
  };
}
