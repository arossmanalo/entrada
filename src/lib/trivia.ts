import { MAX_QUIZ_CHOICES, MAX_QUIZ_QUESTIONS } from './quiz';

/** How the guest who pressed first answers: on their phone, or out loud for the host to mark. */
export const ANSWER_MODES = ['phone', 'host'] as const;
export type AnswerMode = (typeof ANSWER_MODES)[number];

/**
 * A question while it is being written. It holds both kinds of answer, so switching how
 * guests answer never loses what was typed.
 */
export interface TriviaDraft {
  prompt: string;
  choices: string[];
  correct: number;
  answer: string;
}

/** A question as saved: only the kind of answer its trivia uses. */
export type TriviaQuestion =
  | { prompt: string; choices: string[]; correct: number }
  | { prompt: string; answer: string };

const MAX_ANSWER = 100;

export function draftOf(question: TriviaQuestion): TriviaDraft {
  if ('answer' in question) return { prompt: question.prompt, choices: [question.answer, ''], correct: 0, answer: question.answer };
  const { prompt, choices, correct } = question;
  return { prompt, choices: [...choices], correct, answer: choices[correct] ?? '' };
}

export function questionOf(draft: TriviaDraft, mode: AnswerMode): TriviaQuestion {
  const prompt = draft.prompt.trim();
  return mode === 'host'
    ? { prompt, answer: draft.answer.trim() }
    : { prompt, choices: draft.choices.map((choice) => choice.trim()), correct: draft.correct };
}

/** Carries the right answer over when the host changes how guests answer. */
export function switchedDraft(draft: TriviaDraft, to: AnswerMode): TriviaDraft {
  const marked = draft.choices[draft.correct] ?? '';
  if (to === 'host') return draft.answer.trim() ? draft : { ...draft, answer: marked };
  if (marked.trim()) return draft;
  return { ...draft, choices: draft.choices.map((choice, index) => (index === draft.correct ? draft.answer : choice)) };
}

/**
 * Why a trivia can't be saved yet, naming the question to fix, or null when it can.
 * Mirrors the checks in save_trivia so the host sees a useful message before saving.
 */
export function triviaProblem(title: string, questions: readonly TriviaQuestion[]): string | null {
  const name = title.trim();
  if (!name) return 'Give the trivia a name.';
  if (name.length > 120) return 'Keep the trivia name under 120 characters.';
  if (questions.length === 0) return 'Add at least one question.';
  if (questions.length > MAX_QUIZ_QUESTIONS) return `Use at most ${MAX_QUIZ_QUESTIONS} questions.`;
  for (const [index, question] of questions.entries()) {
    const label = `Question ${index + 1}`;
    if (!question.prompt.trim()) return `${label} needs its text.`;
    if (question.prompt.trim().length > 200) return `${label} is too long; keep it under 200 characters.`;
    const answers = 'answer' in question ? [question.answer] : question.choices;
    if ('answer' in question && !question.answer.trim()) return `${label} needs its answer, so you can tell if a guest is right.`;
    if (answers.some((answer) => !answer.trim())) return `${label} has an empty answer.`;
    if (answers.some((answer) => answer.trim().length > MAX_ANSWER)) return `${label} has an answer over ${MAX_ANSWER} characters.`;
    if ('answer' in question) continue;
    if (question.choices.length < 2 || question.choices.length > MAX_QUIZ_CHOICES) {
      return `${label} needs 2 to ${MAX_QUIZ_CHOICES} answers.`;
    }
    if (question.choices[question.correct] === undefined) return `${label} needs one answer marked correct.`;
  }
  return null;
}

/** What the main screen shows of a running trivia. */
export type TriviaMoment = 'question' | 'turn' | 'answer';

/**
 * The question while the button is open; then the guest who pressed first, who stays up
 * through their verdict; and the answer alone when nobody got it.
 */
export function triviaMoment(state: {
  phase: 'open' | 'closed' | 'reveal';
  holder: string | null;
  verdict: boolean | null;
}): TriviaMoment {
  if (state.phase === 'reveal') return state.holder !== null && state.verdict === true ? 'turn' : 'answer';
  return state.phase === 'closed' && state.holder !== null ? 'turn' : 'question';
}
