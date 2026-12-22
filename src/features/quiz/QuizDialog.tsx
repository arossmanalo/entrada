import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import type { QuizQuestionInput } from '../../api/quiz';
import { quizProblem, MAX_QUIZ_CHOICES, MAX_QUIZ_QUESTIONS } from '../../lib/quiz';
import { Select } from '../../components/Select';
import { ChoiceFields, moved, QuestionLegend } from './QuestionFields';

interface Props {
  title: string;
  submitLabel: string;
  initialTitle: string;
  initialQuestions: readonly QuizQuestionInput[];
  onSubmit: (title: string, questions: QuizQuestionInput[]) => Promise<void>;
  onClose: () => void;
}

const blankQuestion = (): QuizQuestionInput => ({ prompt: '', choices: ['', ''], correct: 0, seconds: 20 });

export function QuizDialog({ title, submitLabel, initialTitle, initialQuestions, onSubmit, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [quizTitle, setQuizTitle] = useState(initialTitle);
  const [questions, setQuestions] = useState<QuizQuestionInput[]>(
    initialQuestions.length > 0 ? initialQuestions.map((q) => ({ ...q, choices: [...q.choices] })) : [blankQuestion()],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  function update(index: number, change: (question: QuizQuestionInput) => QuizQuestionInput) {
    setQuestions((current) => current.map((question, i) => (i === index ? change(question) : question)));
  }

  async function handleSubmit(formEvent: FormEvent) {
    formEvent.preventDefault();
    if (busy) return;
    const cleaned = questions.map((question) => ({
      ...question,
      prompt: question.prompt.trim(),
      choices: question.choices.map((choice) => choice.trim()),
    }));
    const problem = quizProblem(quizTitle, cleaned);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(quizTitle.trim(), cleaned);
      onClose();
    } catch (submitError: unknown) {
      setError(errorMessage(submitError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} className="dialog quiz-dialog" onClose={onClose} aria-labelledby="quiz-dialog-title">
      <form className="dialog__body" onSubmit={(formEvent) => void handleSubmit(formEvent)}>
        <h2 id="quiz-dialog-title">{title}</h2>
        <label className="field">
          <span className="field__label">Quiz name</span>
          <input
            className="input"
            value={quizTitle}
            maxLength={120}
            required
            autoFocus
            placeholder="e.g. Birthday trivia"
            onChange={(changeEvent) => setQuizTitle(changeEvent.target.value)}
          />
        </label>

        <ol className="quiz-dialog__questions">
          {questions.map((question, index) => (
            <li key={index} className="quiz-dialog__question">
              <fieldset className="quiz-dialog__fieldset">
                <QuestionLegend
                  index={index}
                  count={questions.length}
                  onMove={(delta) => setQuestions((current) => moved(current, index, delta))}
                  onDelete={() => setQuestions((current) => current.filter((_, i) => i !== index))}
                />
                <input
                  className="input"
                  value={question.prompt}
                  maxLength={200}
                  aria-label={`Question ${index + 1}`}
                  placeholder="Ask something"
                  onChange={(changeEvent) => update(index, (q) => ({ ...q, prompt: changeEvent.target.value }))}
                />
                <ChoiceFields
                  index={index}
                  choices={question.choices}
                  correct={question.correct}
                  onChange={(change) => update(index, (q) => ({ ...q, ...change }))}
                />
                <div className="quiz-dialog__row">
                  <button
                    className="btn btn--small"
                    type="button"
                    disabled={question.choices.length >= MAX_QUIZ_CHOICES}
                    onClick={() => update(index, (q) => ({ ...q, choices: [...q.choices, ''] }))}
                  >
                    <Plus size={16} aria-hidden="true" />
                    Add answer
                  </button>
                  <label className="quiz-dialog__seconds">
                    Time
                    <Select
                      value={String(question.seconds)}
                      onChange={(seconds) => update(index, (q) => ({ ...q, seconds: Number(seconds) }))}
                      options={[10, 15, 20, 30, 45, 60].map((seconds) => ({
                        value: String(seconds),
                        label: `${seconds} seconds`,
                      }))}
                    />
                  </label>
                </div>
              </fieldset>
            </li>
          ))}
        </ol>
        <p className="field__hint">Pick the right answer with the round button beside it.</p>
        <button
          className="btn quiz-dialog__add"
          type="button"
          disabled={questions.length >= MAX_QUIZ_QUESTIONS}
          onClick={() => setQuestions((current) => [...current, blankQuestion()])}
        >
          <Plus size={18} aria-hidden="true" />
          Add question
        </button>

        {error ? (
          <div className="notice notice--error" role="alert">
            {error}
          </div>
        ) : null}
        <div className="dialog__actions">
          <button className="btn" type="button" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn--primary" type="submit" disabled={busy}>
            {busy ? 'Saving…' : submitLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
