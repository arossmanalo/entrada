import { isMissingSchema } from './errors';
import { QNA_STATUSES, type QnaStatus } from './hub';
import { embeddedOne, obj, oneOf, str } from './parse';
import { WALL_MODES, type WallSetting } from './polls';
import { supabase, unwrap } from './supabase';

export const QUESTION_STATUSES = ['pending', 'approved', 'answered', 'hidden'] as const;
export type QuestionStatus = (typeof QUESTION_STATUSES)[number];

export interface QuestionRow {
  id: string;
  body: string;
  status: QuestionStatus;
  createdAt: string;
  askedBy: string;
}

export interface QuestionsData {
  questions: QuestionRow[];
  votes: { questionId: string }[];
  qnaStatus: QnaStatus;
  wall: WallSetting;
}

/** `unavailable` when the database hasn't had the Q&A migration (0004) run yet. */
export type QuestionsResult = { kind: 'ok'; data: QuestionsData } | { kind: 'unavailable' };

export async function loadQuestions(eventId: string): Promise<QuestionsResult> {
  const [questions, votes, event] = await Promise.all([
    supabase
      .from('questions')
      .select('id, body, status, created_at, guests(full_name)')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false }),
    supabase.from('question_votes').select('question_id').eq('event_id', eventId),
    supabase.from('events').select('qna_status, wall_mode, wall_poll_id').eq('id', eventId).single(),
  ]);
  if ([questions.error, votes.error, event.error].some((error) => error && isMissingSchema(error))) {
    return { kind: 'unavailable' };
  }
  const eventRow = obj(unwrap(event), 'Q&A settings');
  return {
    kind: 'ok',
    data: {
      questions: (unwrap(questions) ?? []).map((row) => {
        const o = obj(row, 'question');
        const guest = embeddedOne(o.guests, 'asker');
        return {
          id: str(o, 'id'),
          body: str(o, 'body'),
          status: oneOf(o, 'status', QUESTION_STATUSES),
          createdAt: str(o, 'created_at'),
          askedBy: guest ? str(guest, 'full_name') : 'Removed guest',
        };
      }),
      votes: (unwrap(votes) ?? []).map((row) => ({ questionId: str(obj(row, 'vote'), 'question_id') })),
      qnaStatus: oneOf(eventRow, 'qna_status', QNA_STATUSES),
      wall: {
        mode: oneOf(eventRow, 'wall_mode', WALL_MODES),
        pollId: typeof eventRow.wall_poll_id === 'string' ? eventRow.wall_poll_id : null,
      },
    },
  };
}

export async function setQuestionStatus(questionId: string, status: QuestionStatus): Promise<void> {
  unwrap(await supabase.from('questions').update({ status }).eq('id', questionId));
}

export async function setQnaStatus(eventId: string, status: QnaStatus): Promise<void> {
  unwrap(await supabase.from('events').update({ qna_status: status }).eq('id', eventId));
}
