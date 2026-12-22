import { SlideMark } from './SlideMark';
import './ChoiceCards.css';

interface Choice<Value extends string> {
  value: Value;
  label: string;
  hint: string;
}

interface Props<Value extends string> {
  legend: string;
  /** The radio group's name, unique on the page. */
  name: string;
  choices: readonly Choice<Value>[];
  value: Value;
  disabled?: boolean;
  onChange: (value: Value) => void;
}

/** Picks one of a few states, each with a line saying what it does. */
export function ChoiceCards<Value extends string>({ legend, name, choices, value, disabled, onChange }: Props<Value>) {
  return (
    <fieldset className="choice-cards">
      <legend className="field__label">{legend}</legend>
      <div className="choice-cards__row">
        <SlideMark className="choice-cards__mark" selector=":has(input:checked)" activeKey={value} />
        {choices.map((choice) => (
          <label key={choice.value} className="choice-card">
            <input
              type="radio"
              name={name}
              value={choice.value}
              checked={choice.value === value}
              disabled={disabled}
              onChange={() => onChange(choice.value)}
            />
            <span className="choice-card__name">{choice.label}</span>
            <span className="choice-card__hint">{choice.hint}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
