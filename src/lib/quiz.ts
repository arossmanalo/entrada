export const MAX_QUIZ_QUESTIONS = 50;
export const MAX_QUIZ_CHOICES = 4;

interface QuestionDraft {
  prompt: string;
  choices: readonly string[];
  correct: number;
  seconds: number;
}

/**
 * Why a quiz can't be saved yet, naming the question to fix, or null when it can.
 * Mirrors the checks in save_quiz so the host sees a useful message before saving.
 */
export function quizProblem(title: string, questions: readonly QuestionDraft[]): string | null {
  const name = title.trim();
  if (!name) return 'Give the quiz a name.';
  if (name.length > 120) return 'Keep the quiz name under 120 characters.';
  if (questions.length === 0) return 'Add at least one question.';
  if (questions.length > MAX_QUIZ_QUESTIONS) return `Use at most ${MAX_QUIZ_QUESTIONS} questions.`;
  for (const [index, question] of questions.entries()) {
    const label = `Question ${index + 1}`;
    if (!question.prompt.trim()) return `${label} needs its text.`;
    if (question.prompt.trim().length > 200) return `${label} is too long; keep it under 200 characters.`;
    if (question.choices.length < 2 || question.choices.length > MAX_QUIZ_CHOICES) {
      return `${label} needs 2 to ${MAX_QUIZ_CHOICES} answers.`;
    }
    if (question.choices.some((choice) => !choice.trim())) return `${label} has an empty answer.`;
    if (question.choices.some((choice) => choice.trim().length > 100)) {
      return `${label} has an answer over 100 characters.`;
    }
    if (!Number.isInteger(question.correct) || question.correct < 0 || question.correct >= question.choices.length) {
      return `${label} needs one answer marked correct.`;
    }
    if (!Number.isInteger(question.seconds) || question.seconds < 5 || question.seconds > 120) {
      return `${label} needs a time from 5 to 120 seconds.`;
    }
  }
  return null;
}
