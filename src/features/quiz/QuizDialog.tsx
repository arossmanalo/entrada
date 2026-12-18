import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import type { QuizQuestionInput } from '../../api/quiz';
import { quizProblem, MAX_QUIZ_CHOICES, MAX_QUIZ_QUESTIONS } from '../../lib/quiz';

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

  function move(index: number, delta: number) {
    setQuestions((current) => {
      const next = [...current];
      const a = next[index];
      const b = next[index + delta];
      if (!a || !b) return current;
      next[index] = b;
      next[index + delta] = a;
      return next;
    });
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
                <legend className="quiz-dialog__legend">
                  Question {index + 1}
                  <span className="quiz-dialog__tools">
                    <button
                      className="btn btn--quiet btn--small"
                      type="button"
                      aria-label={`Move question ${index + 1} up`}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUp size={16} aria-hidden="true" />
                    </button>
                    <button
                      className="btn btn--quiet btn--small"
                      type="button"
                      aria-label={`Move question ${index + 1} down`}
                      disabled={index === questions.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown size={16} aria-hidden="true" />
                    </button>
                    <button
                      className="btn btn--quiet btn--small"
                      type="button"
                      aria-label={`Delete question ${index + 1}`}
                      disabled={questions.length === 1}
                      onClick={() => setQuestions((current) => current.filter((_, i) => i !== index))}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </span>
                </legend>
                <input
                  className="input"
                  value={question.prompt}
                  maxLength={200}
                  aria-label={`Question ${index + 1}`}
                  placeholder="Ask something"
                  onChange={(changeEvent) => update(index, (q) => ({ ...q, prompt: changeEvent.target.value }))}
                />
                <div className="quiz-dialog__choices" role="radiogroup" aria-label={`Answers for question ${index + 1}`}>
                  {question.choices.map((choice, choiceIndex) => (
                    <div key={choiceIndex} className="quiz-dialog__choice">
                      <input
                        type="radio"
                        name={`correct-${index}`}
                        checked={question.correct === choiceIndex}
                        aria-label={`Answer ${choiceIndex + 1} is correct`}
                        onChange={() => update(index, (q) => ({ ...q, correct: choiceIndex }))}
                      />
                      <input
                        className="input"
                        value={choice}
                        maxLength={100}
                        aria-label={`Answer ${choiceIndex + 1}`}
                        onChange={(changeEvent) =>
                          update(index, (q) => ({
                            ...q,
                            choices: q.choices.map((c, i) => (i === choiceIndex ? changeEvent.target.value : c)),
                          }))
                        }
                      />
                      <button
                        className="btn btn--quiet btn--small"
                        type="button"
                        aria-label={`Remove answer ${choiceIndex + 1}`}
                        disabled={question.choices.length <= 2}
                        onClick={() =>
                          update(index, (q) => {
                            const choices = q.choices.filter((_, i) => i !== choiceIndex);
                            const correct =
                              q.correct === choiceIndex ? 0 : q.correct > choiceIndex ? q.correct - 1 : q.correct;
                            return { ...q, choices, correct };
                          })
                        }
                      >
                        <X size={16} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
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
                    <select
                      className="select"
                      value={question.seconds}
                      onChange={(changeEvent) =>
                        update(index, (q) => ({ ...q, seconds: Number(changeEvent.target.value) }))
                      }
                    >
                      {[10, 15, 20, 30, 45, 60].map((seconds) => (
                        <option key={seconds} value={seconds}>
                          {seconds} seconds
                        </option>
                      ))}
                    </select>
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
