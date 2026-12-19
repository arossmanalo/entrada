import { isMissingSchema } from './errors';
import { DataShapeError, arr, num, obj, oneOf, str, type Obj } from './parse';
import { WALL_MODES, type WallSetting } from './polls';
import { supabase, unwrap } from './supabase';

export const QUIZ_STATUSES = ['draft', 'live', 'finished'] as const;
export type QuizStatus = (typeof QUIZ_STATUSES)[number];
export type QuizPhase = 'question' | 'reveal';
export type QuizAction = 'start' | 'reveal' | 'next' | 'finish' | 'reset';

export interface QuizQuestionInput {
  prompt: string;
  choices: string[];
  correct: number;
  seconds: number;
}

export interface QuizQuestionRow extends QuizQuestionInput {
  id: string;
  position: number;
}

export interface QuizRow {
  id: string;
  title: string;
  status: QuizStatus;
  currentIndex: number | null;
  phase: QuizPhase | null;
  questions: QuizQuestionRow[];
}

export interface QuizzesData {
  quizzes: QuizRow[];
  wall: WallSetting & { quizId: string | null };
}

export type QuizzesResult = { kind: 'ok'; data: QuizzesData } | { kind: 'unavailable' };

export function numOrNull(o: Obj, key: string): number | null {
  return o[key] === null || o[key] === undefined ? null : num(o, key);
}

export function textList(value: unknown, what: string): string[] {
  return arr(value, what).map((item) => {
    if (typeof item !== 'string') throw new DataShapeError(`${what} has an item that is not text`);
    return item;
  });
}

function parseQuiz(value: unknown): QuizRow {
  const o = obj(value, 'quiz');
  const questions = arr(o.quiz_questions, 'quiz questions').map((question) => {
    const q = obj(question, 'quiz question');
    return {
      id: str(q, 'id'),
      position: num(q, 'position'),
      prompt: str(q, 'prompt'),
      choices: textList(q.choices, 'choices'),
      correct: num(q, 'correct_index'),
      seconds: num(q, 'seconds'),
    };
  });
  questions.sort((a, b) => a.position - b.position);
  return {
    id: str(o, 'id'),
    title: str(o, 'title'),
    status: oneOf(o, 'status', QUIZ_STATUSES),
    currentIndex: numOrNull(o, 'current_index'),
    phase: o.phase === null ? null : oneOf(o, 'phase', ['question', 'reveal'] as const),
    questions,
  };
}

export async function loadQuizzes(eventId: string): Promise<QuizzesResult> {
  const [quizzes, event] = await Promise.all([
    supabase
      .from('quizzes')
      .select(
        'id, title, status, current_index, phase, created_at, ' +
          'quiz_questions(id, position, prompt, choices, correct_index, seconds)',
      )
      .eq('event_id', eventId)
      .order('created_at'),
    supabase.from('events').select('wall_mode, wall_poll_id, wall_quiz_id').eq('id', eventId).single(),
  ]);
  if ([quizzes.error, event.error].some((error) => error && isMissingSchema(error))) return { kind: 'unavailable' };
  const eventRow = obj(unwrap(event), 'wall setting');
  return {
    kind: 'ok',
    data: {
      quizzes: (unwrap(quizzes) ?? []).map(parseQuiz),
      wall: {
        mode: oneOf(eventRow, 'wall_mode', WALL_MODES),
        pollId: typeof eventRow.wall_poll_id === 'string' ? eventRow.wall_poll_id : null,
        quizId: typeof eventRow.wall_quiz_id === 'string' ? eventRow.wall_quiz_id : null,
      },
    },
  };
}

/** Creates the quiz when `quizId` is null; otherwise rewrites a draft. All in one transaction. */
export async function saveQuiz(
  eventId: string,
  quizId: string | null,
  title: string,
  questions: readonly QuizQuestionInput[],
): Promise<void> {
  unwrap(
    await supabase.rpc('save_quiz', {
      p_event_id: eventId,
      p_quiz_id: quizId,
      p_title: title,
      p_questions: questions,
    }),
  );
}

export async function quizControl(quizId: string, action: QuizAction, expectedIndex: number | null): Promise<void> {
  unwrap(
    await supabase.rpc('quiz_control', { p_quiz_id: quizId, p_action: action, p_expected_index: expectedIndex }),
  );
}

/**
 * Back one question, to its answer and results; answering doesn't reopen. Needs migration
 * 0018: before it the function is missing and this says so.
 */
export async function quizBack(quizId: string, expectedIndex: number): Promise<void> {
  const result = await supabase.rpc('quiz_back', { p_quiz_id: quizId, p_expected_index: expectedIndex });
  if (result.error && isMissingSchema(result.error)) {
    throw new Error('Run migration 0018 in Supabase to go back a question.');
  }
  unwrap(result);
}

/** Guest ids inside a quiz's top N (ties at the cut-off included). */
export async function quizTopIds(quizId: string, top: number): Promise<Set<string>> {
  const value: unknown = unwrap(await supabase.rpc('admin_quiz_top', { p_quiz_id: quizId, p_top: top }));
  return new Set(
    arr(value, 'top players').map((id) => {
      if (typeof id !== 'string') throw new DataShapeError('player id is not text');
      return id;
    }),
  );
}

export async function deleteQuiz(quizId: string): Promise<void> {
  unwrap(await supabase.from('quizzes').delete().eq('id', quizId));
}

export async function showQuizOnWall(eventId: string, quizId: string | null): Promise<void> {
  const patch = quizId ? { wall_mode: 'quiz', wall_quiz_id: quizId } : { wall_mode: 'welcome' };
  unwrap(await supabase.from('events').update(patch).eq('id', eventId));
}

export interface QuizResult {
  name: string;
  score: number;
  correct: number;
  rank: number;
}

export interface HostState {
  secondsLeft: number | null;
  answers: number;
  players: number;
  results: QuizResult[];
}

export async function getHostState(quizId: string): Promise<HostState> {
  const o = obj(unwrap(await supabase.rpc('admin_quiz_state', { p_quiz_id: quizId })), 'host state');
  return {
    secondsLeft: numOrNull(o, 'seconds_left'),
    answers: num(o, 'answers'),
    players: num(o, 'players'),
    results: arr(o.results, 'results').map((row) => {
      const r = obj(row, 'result');
      return { name: str(r, 'name'), score: num(r, 'score'), correct: num(r, 'correct'), rank: num(r, 'rank') };
    }),
  };
}
