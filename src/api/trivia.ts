import { ANSWER_MODES, type AnswerMode, type TriviaQuestion } from '../lib/trivia';
import { isMissingSchema } from './errors';
import { arr, bool, num, obj, oneOf, str, strOrNull, type Obj } from './parse';
import { numOrNull, textList } from './quiz';
import { supabase, unwrap } from './supabase';

export type TriviaStatus = 'draft' | 'live' | 'finished';
export type TriviaPhase = 'ready' | 'open' | 'closed' | 'reveal';
/** Steps that only make sense for the screen the host is looking at, so they carry its step. */
export type TriviaMove = 'open' | 'correct' | 'incorrect' | 'reveal' | 'next';

const ASKED_PHASES = ['open', 'closed', 'reveal'] as const;

// ---------------------------------------------------------------------------
// The host
// ---------------------------------------------------------------------------

export interface TriviaRow {
  id: string;
  title: string;
  answerMode: AnswerMode;
  status: TriviaStatus;
  questions: TriviaQuestion[];
}

export interface TriviasData {
  trivias: TriviaRow[];
  /** The trivia on the main screen, if that's what it shows. */
  onScreenId: string | null;
}

/** `unavailable` when the database hasn't had the trivia migration (0020) run yet. */
export type TriviasResult = { kind: 'ok'; data: TriviasData } | { kind: 'unavailable' };

function boolOrNull(o: Obj, key: string): boolean | null {
  return o[key] === null || o[key] === undefined ? null : bool(o, key);
}

function parseTrivia(value: unknown): TriviaRow {
  const o = obj(value, 'trivia');
  const questions = arr(o.trivia_questions, 'trivia questions').map((question) => obj(question, 'trivia question'));
  questions.sort((a, b) => num(a, 'position') - num(b, 'position'));
  return {
    id: str(o, 'id'),
    title: str(o, 'title'),
    answerMode: oneOf(o, 'answer_mode', ANSWER_MODES),
    status: oneOf(o, 'status', ['draft', 'live', 'finished'] as const),
    questions: questions.map((q) => {
      const prompt = str(q, 'prompt');
      return q.choices === null
        ? { prompt, answer: str(q, 'answer') }
        : { prompt, choices: textList(q.choices, 'choices'), correct: num(q, 'correct_index') };
    }),
  };
}

export async function loadTrivias(eventId: string): Promise<TriviasResult> {
  const [trivias, event] = await Promise.all([
    supabase
      .from('trivias')
      .select('id, title, answer_mode, status, trivia_questions(position, prompt, choices, correct_index, answer)')
      .eq('event_id', eventId)
      .order('created_at'),
    supabase.from('events').select('wall_mode, wall_trivia_id').eq('id', eventId).single(),
  ]);
  if ([trivias.error, event.error].some((error) => error && isMissingSchema(error))) return { kind: 'unavailable' };
  const wall = obj(unwrap(event), 'wall setting');
  return {
    kind: 'ok',
    data: {
      trivias: (unwrap(trivias) ?? []).map(parseTrivia),
      onScreenId: wall.wall_mode === 'trivia' ? strOrNull(wall, 'wall_trivia_id') : null,
    },
  };
}

/** Creates the trivia when `triviaId` is null; otherwise rewrites a draft. All in one transaction. */
export async function saveTrivia(
  eventId: string,
  triviaId: string | null,
  title: string,
  answerMode: AnswerMode,
  questions: readonly TriviaQuestion[],
): Promise<void> {
  unwrap(
    await supabase.rpc('save_trivia', {
      p_event_id: eventId,
      p_trivia_id: triviaId,
      p_title: title,
      p_answer_mode: answerMode,
      p_questions: questions,
    }),
  );
}

export async function triviaControl(triviaId: string, action: 'start' | 'finish' | 'reset'): Promise<void> {
  unwrap(await supabase.rpc('trivia_control', { p_trivia_id: triviaId, p_action: action }));
}

export async function triviaMove(triviaId: string, move: TriviaMove, step: number): Promise<void> {
  unwrap(await supabase.rpc('trivia_control', { p_trivia_id: triviaId, p_action: move, p_expected_step: step }));
}

export async function deleteTrivia(triviaId: string): Promise<void> {
  unwrap(await supabase.from('trivias').delete().eq('id', triviaId));
}

export interface TriviaScore {
  name: string;
  correct: number;
  rank: number;
}

export interface TriviaHostState {
  step: number;
  /** Null once the trivia has finished. */
  index: number | null;
  phase: TriviaPhase | null;
  players: number;
  /** The guest who pressed first; `correct` stays null while they answer. */
  floor: { name: string; choice: number | null; correct: boolean | null } | null;
  missed: string[];
  results: TriviaScore[];
}

function parseScore(value: unknown): TriviaScore {
  const o = obj(value, 'trivia score');
  return { name: str(o, 'name'), correct: num(o, 'correct'), rank: num(o, 'rank') };
}

export async function getTriviaHostState(triviaId: string): Promise<TriviaHostState> {
  const o = obj(unwrap(await supabase.rpc('admin_trivia_state', { p_trivia_id: triviaId })), 'trivia state');
  const floor = o.floor === null ? null : obj(o.floor, 'floor');
  return {
    step: num(o, 'step'),
    index: numOrNull(o, 'index'),
    phase: o.phase === null ? null : oneOf(o, 'phase', ['ready', ...ASKED_PHASES] as const),
    players: num(o, 'players'),
    floor: floor
      ? { name: str(floor, 'name'), choice: numOrNull(floor, 'choice'), correct: boolOrNull(floor, 'correct') }
      : null,
    missed: textList(o.missed, 'missed'),
    results: arr(o.results, 'trivia results').map(parseScore),
  };
}

// ---------------------------------------------------------------------------
// Guests' phones and the main screen
// ---------------------------------------------------------------------------

/** What phones and the main screen both know about the question being asked. */
interface AskedQuestion {
  kind: 'live';
  title: string;
  total: number;
  index: number;
  phase: (typeof ASKED_PHASES)[number];
  answerMode: AnswerMode;
  prompt: string;
  holder: string | null;
  verdict: boolean | null;
  /** Null until the reveal. */
  answer: string | null;
}

interface ReadyTrivia {
  kind: 'ready';
  title: string;
  total: number;
}

export interface HubTriviaLive extends AskedQuestion {
  questionId: string;
  /** This guest pressed first. */
  mine: boolean;
  /** This guest already answered this question wrongly. */
  missed: boolean;
  /** Only for the guest whose turn it is, while they answer on their phone. */
  choices: string[] | null;
}

export type HubTrivia =
  | ReadyTrivia
  | HubTriviaLive
  | { kind: 'finished'; title: string; total: number; myCorrect: number };

export interface WallTriviaLive extends AskedQuestion {
  choices: string[] | null;
  attempts: number;
  /** The choice the guest picked on their phone. */
  said: string | null;
}

export type WallTrivia =
  | ReadyTrivia
  | WallTriviaLive
  | { kind: 'finished'; title: string; total: number; board: TriviaScore[] };

function parseAsked(o: Obj): AskedQuestion {
  return {
    kind: 'live',
    title: str(o, 'title'),
    total: num(o, 'total'),
    index: num(o, 'index'),
    phase: oneOf(o, 'phase', ASKED_PHASES),
    answerMode: oneOf(o, 'answer_mode', ANSWER_MODES),
    prompt: str(o, 'prompt'),
    holder: strOrNull(o, 'holder'),
    verdict: boolOrNull(o, 'verdict'),
    answer: strOrNull(o, 'answer'),
  };
}

function choicesOf(o: Obj): string[] | null {
  return o.choices === null || o.choices === undefined ? null : textList(o.choices, 'choices');
}

const SHOWN_STATUSES = ['ready', 'live', 'finished'] as const;

export function parseWallTrivia(value: unknown): WallTrivia {
  const o = obj(value, 'wall trivia');
  const kind = oneOf(o, 'status', SHOWN_STATUSES);
  if (kind === 'live') {
    return { ...parseAsked(o), choices: choicesOf(o), attempts: num(o, 'attempts'), said: strOrNull(o, 'said') };
  }
  const about = { title: str(o, 'title'), total: num(o, 'total') };
  return kind === 'ready' ? { kind, ...about } : { kind, ...about, board: arr(o.board, 'trivia board').map(parseScore) };
}

/** The trivia this guest can play, or null when none is running (or the database has no trivia yet). */
export async function getHubTrivia(slug: string, token: string): Promise<HubTrivia | null> {
  const result = await supabase.rpc('hub_trivia', { p_slug: slug, p_token: token });
  if (result.error && isMissingSchema(result.error)) return null;
  const data: unknown = unwrap(result);
  if (data === null) return null;
  const o = obj(data, 'trivia');
  const kind = oneOf(o, 'status', SHOWN_STATUSES);
  if (kind === 'live') {
    return {
      ...parseAsked(o),
      questionId: str(o, 'question_id'),
      mine: bool(o, 'mine'),
      missed: bool(o, 'missed'),
      choices: choicesOf(o),
    };
  }
  const about = { title: str(o, 'title'), total: num(o, 'total') };
  return kind === 'ready' ? { kind, ...about } : { kind, ...about, myCorrect: num(o, 'my_correct') };
}

/** Presses the button. False when somebody else was first. */
export async function buzzTrivia(slug: string, token: string, questionId: string): Promise<boolean> {
  return unwrap(await supabase.rpc('buzz_trivia', { p_slug: slug, p_token: token, p_question_id: questionId })) === true;
}

export async function answerTrivia(slug: string, token: string, questionId: string, choice: number): Promise<void> {
  unwrap(
    await supabase.rpc('answer_trivia', { p_slug: slug, p_token: token, p_question_id: questionId, p_choice: choice }),
  );
}
