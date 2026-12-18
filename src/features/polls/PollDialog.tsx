import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import { MAX_OPTION_LENGTH, MAX_POLL_OPTIONS, MAX_QUESTION_LENGTH, cleanOptions, pollProblem } from '../../lib/polls';

interface Props {
  title: string;
  labels: { questionLabel: string; optionsLabel: string; placeholder: string; addOption: string; option: string };
  submitLabel: string;
  initialQuestion: string;
  initialOptions: readonly string[];
  onSubmit: (question: string, options: string[]) => Promise<void>;
  onClose: () => void;
}

export function PollDialog({ title, labels, submitLabel, initialQuestion, initialOptions, onSubmit, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [question, setQuestion] = useState(initialQuestion);
  const [options, setOptions] = useState<string[]>(initialOptions.length >= 2 ? [...initialOptions] : ['', '']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const cleaned = cleanOptions(options);
    const problem = pollProblem(question, cleaned);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(question.trim(), cleaned);
      onClose();
    } catch (submitError: unknown) {
      setError(errorMessage(submitError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} aria-labelledby="poll-dialog-title">
      <form className="dialog__body" onSubmit={(event) => void handleSubmit(event)}>
        <h2 id="poll-dialog-title">{title}</h2>
        <label className="field">
          <span className="field__label">{labels.questionLabel}</span>
          <input
            className="input"
            value={question}
            maxLength={MAX_QUESTION_LENGTH}
            required
            autoFocus
            placeholder={labels.placeholder}
            onChange={(event) => setQuestion(event.target.value)}
          />
        </label>
        <fieldset className="poll-dialog__options">
          <legend className="field__label">{labels.optionsLabel}</legend>
          {options.map((option, index) => (
            <div key={index} className="poll-dialog__option">
              <input
                className="input"
                value={option}
                maxLength={MAX_OPTION_LENGTH}
                aria-label={`${labels.option} ${index + 1}`}
                onChange={(event) =>
                  setOptions((current) => current.map((value, i) => (i === index ? event.target.value : value)))
                }
              />
              <button
                className="btn btn--quiet btn--small"
                type="button"
                aria-label={`Remove ${labels.option.toLowerCase()} ${index + 1}`}
                disabled={options.length <= 2}
                onClick={() => setOptions((current) => current.filter((_, i) => i !== index))}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          ))}
          <button
            className="btn btn--small poll-dialog__add"
            type="button"
            disabled={options.length >= MAX_POLL_OPTIONS}
            onClick={() => setOptions((current) => [...current, ''])}
          >
            <Plus size={16} aria-hidden="true" />
            {labels.addOption}
          </button>
        </fieldset>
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
