import { ArrowDown, ArrowUp, Trash2, X } from 'lucide-react';

/** Heads one question in a quiz or trivia being written: its number, its order and removing it. */
export function QuestionLegend({
  index,
  count,
  onMove,
  onDelete,
}: {
  index: number;
  count: number;
  onMove: (delta: -1 | 1) => void;
  onDelete: () => void;
}) {
  const number = index + 1;
  return (
    <legend className="quiz-dialog__legend">
      Question {number}
      <span className="quiz-dialog__tools">
        <button
          className="btn btn--quiet btn--small"
          type="button"
          aria-label={`Move question ${number} up`}
          disabled={index === 0}
          onClick={() => onMove(-1)}
        >
          <ArrowUp size={16} aria-hidden="true" />
        </button>
        <button
          className="btn btn--quiet btn--small"
          type="button"
          aria-label={`Move question ${number} down`}
          disabled={index === count - 1}
          onClick={() => onMove(1)}
        >
          <ArrowDown size={16} aria-hidden="true" />
        </button>
        <button
          className="btn btn--quiet btn--small"
          type="button"
          aria-label={`Delete question ${number}`}
          disabled={count === 1}
          onClick={onDelete}
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </span>
    </legend>
  );
}

/** The choices for one question, with a round button beside each to mark the right one. */
export function ChoiceFields({
  index,
  choices,
  correct,
  onChange,
}: {
  index: number;
  choices: readonly string[];
  correct: number;
  onChange: (change: { choices: string[]; correct: number }) => void;
}) {
  return (
    <div className="quiz-dialog__choices" role="radiogroup" aria-label={`Answers for question ${index + 1}`}>
      {choices.map((choice, choiceIndex) => (
        <div key={choiceIndex} className="quiz-dialog__choice">
          <input
            type="radio"
            name={`correct-${index}`}
            checked={correct === choiceIndex}
            aria-label={`Answer ${choiceIndex + 1} is correct`}
            onChange={() => onChange({ choices: [...choices], correct: choiceIndex })}
          />
          <input
            className="input"
            value={choice}
            maxLength={100}
            aria-label={`Answer ${choiceIndex + 1}`}
            onChange={(changeEvent) =>
              onChange({ choices: choices.map((c, i) => (i === choiceIndex ? changeEvent.target.value : c)), correct })
            }
          />
          <button
            className="btn btn--quiet btn--small"
            type="button"
            aria-label={`Remove answer ${choiceIndex + 1}`}
            disabled={choices.length <= 2}
            onClick={() =>
              onChange({
                choices: choices.filter((_, i) => i !== choiceIndex),
                correct: correct === choiceIndex ? 0 : correct > choiceIndex ? correct - 1 : correct,
              })
            }
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

/** The list with one item moved a place up or down; unchanged at either end. */
export function moved<T>(list: readonly T[], index: number, delta: -1 | 1): T[] {
  const next = [...list];
  const [item] = next.splice(index, 1);
  if (item === undefined || index + delta < 0 || index + delta > next.length) return [...list];
  next.splice(index + delta, 0, item);
  return next;
}
