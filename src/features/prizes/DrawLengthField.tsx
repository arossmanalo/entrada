import { DRAW_SECONDS } from '../../lib/raffle/drawLength';
import './DrawLengthField.css';

interface Props {
  seconds: number;
  onChange: (seconds: number) => void;
  hint?: string;
}

/** Picks how long a draw plays on the main screen. */
export function DrawLengthField({ seconds, onChange, hint }: Props) {
  return (
    <label className="field draw-length">
      <span className="field__label draw-length__label">
        Draw length
        <output className="tabular">{seconds} seconds</output>
      </span>
      <input
        type="range"
        min={DRAW_SECONDS.least}
        max={DRAW_SECONDS.most}
        value={seconds}
        aria-valuetext={`${seconds} seconds`}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
      {hint ? <span className="field__hint">{hint}</span> : null}
    </label>
  );
}
