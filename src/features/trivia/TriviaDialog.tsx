import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import { ChoiceCards } from '../../components/ChoiceCards';
import { MAX_QUIZ_CHOICES, MAX_QUIZ_QUESTIONS } from '../../lib/quiz';
import {
  draftOf,
  questionOf,
  switchedDraft,
  triviaProblem,
  type AnswerMode,
  type TriviaDraft,
  type TriviaQuestion,
} from '../../lib/trivia';
import { ChoiceFields, moved, QuestionLegend } from '../quiz/QuestionFields';

export interface TriviaInput {
  title: string;
  answerMode: AnswerMode;
  questions: TriviaQuestion[];
}

interface Props {
  title: string;
  submitLabel: string;
  initial: TriviaInput | null;
  onSubmit: (input: TriviaInput) => Promise<void>;
  onClose: () => void;
}

const MODE_CHOICES = [
  {
    value: 'host',
    label: 'Out loud',
    hint: 'They say their answer. You tap Correct or Incorrect here.',
  },
  {
    value: 'phone',
    label: 'On their phone',
    hint: 'The choices appear on their phone, and the answer is marked for you.',
  },
] as const;

const blankQuestion = (): TriviaDraft => ({ prompt: '', choices: ['', ''], correct: 0, answer: '' });

/** Writes a trivia: how the first guest answers, then the questions with the kind of answer that needs. */
export function TriviaDialog({ title, submitLabel, initial, onSubmit, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(initial?.title ?? '');
  const [mode, setMode] = useState<AnswerMode>(initial?.answerMode ?? 'host');
  const [questions, setQuestions] = useState<TriviaDraft[]>(() => initial?.questions.map(draftOf) ?? [blankQuestion()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  function update(index: number, change: Partial<TriviaDraft>) {
    setQuestions((current) => current.map((question, i) => (i === index ? { ...question, ...change } : question)));
  }

  function changeMode(next: AnswerMode) {
    setMode(next);
    setQuestions((current) => current.map((question) => switchedDraft(question, next)));
  }

  async function handleSubmit(formEvent: FormEvent) {
    formEvent.preventDefault();
    if (busy) return;
    const input = { title: name.trim(), answerMode: mode, questions: questions.map((draft) => questionOf(draft, mode)) };
    const problem = triviaProblem(input.title, input.questions);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(input);
      onClose();
    } catch (submitError: unknown) {
      setError(errorMessage(submitError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} className="dialog quiz-dialog" onClose={onClose} aria-labelledby="trivia-dialog-title">
      <form className="dialog__body" onSubmit={(formEvent) => void handleSubmit(formEvent)}>
        <h2 id="trivia-dialog-title">{title}</h2>
        <label className="field">
          <span className="field__label">Trivia name</span>
          <input
            className="input"
            value={name}
            maxLength={120}
            required
            autoFocus
            placeholder="e.g. How well do you know her?"
            onChange={(changeEvent) => setName(changeEvent.target.value)}
          />
        </label>
        <ChoiceCards
          legend="How the first guest to press answers"
          name="trivia-answer-mode"
          choices={MODE_CHOICES}
          value={mode}
          disabled={busy}
          onChange={changeMode}
        />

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
                  onChange={(changeEvent) => update(index, { prompt: changeEvent.target.value })}
                />
                {mode === 'host' ? (
                  <label className="field">
                    <span className="field__label">Answer</span>
                    <input
                      className="input"
                      value={question.answer}
                      maxLength={100}
                      onChange={(changeEvent) => update(index, { answer: changeEvent.target.value })}
                    />
                  </label>
                ) : (
                  <>
                    <ChoiceFields
                      index={index}
                      choices={question.choices}
                      correct={question.correct}
                      onChange={(change) => update(index, change)}
                    />
                    <button
                      className="btn btn--small quiz-dialog__add"
                      type="button"
                      disabled={question.choices.length >= MAX_QUIZ_CHOICES}
                      onClick={() => update(index, { choices: [...question.choices, ''] })}
                    >
                      <Plus size={16} aria-hidden="true" />
                      Add answer
                    </button>
                  </>
                )}
              </fieldset>
            </li>
          ))}
        </ol>
        <p className="field__hint">
          {mode === 'host'
            ? 'Only you see the answers until you reveal them.'
            : 'Pick the right answer with the round button beside it. The choices also show on the main screen.'}
        </p>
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
