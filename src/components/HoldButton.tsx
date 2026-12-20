import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import './HoldButton.css';

/** Must match the fill's transition in HoldButton.css. */
const HOLD_MS = 800;
const HINT_MS = 1800;

type Props = {
  /** The accessible name, such as "Undo check-in for Ana Cruz". */
  label: string;
  /** Shown briefly when a press is let go too early, such as "Hold to undo". */
  hint: string;
  disabled?: boolean;
  className?: string;
  /** Runs once the button has been held down the whole time. */
  onHold: () => void;
  /**
   * Runs instead for a keyboard or screen-reader press, which can't be held: the caller asks
   * for confirmation another way.
   */
  onPressWithoutHold: () => void;
  children: ReactNode;
};

/**
 * A button for an action that's easy to hit by mistake: with a mouse or a finger it must be
 * held down while it fills, and letting go early does nothing but say how it works.
 */
export function HoldButton({ label, hint, disabled, className, onHold, onPressWithoutHold, children }: Props) {
  const [holding, setHolding] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const holdTimer = useRef<number | undefined>(undefined);
  const hintTimer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      window.clearTimeout(holdTimer.current);
      window.clearTimeout(hintTimer.current);
    },
    [],
  );

  function start(event: PointerEvent<HTMLButtonElement>) {
    if (disabled || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    window.clearTimeout(hintTimer.current);
    setShowHint(false);
    setHolding(true);
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = undefined;
      setHolding(false);
      onHold();
    }, HOLD_MS);
  }

  function stop() {
    if (holdTimer.current === undefined) return;
    window.clearTimeout(holdTimer.current);
    holdTimer.current = undefined;
    setHolding(false);
    setShowHint(true);
    hintTimer.current = window.setTimeout(() => setShowHint(false), HINT_MS);
  }

  return (
    <span className="hold-button">
      <button
        className={`hold-button__control${className ? ` ${className}` : ''}`}
        type="button"
        disabled={disabled}
        aria-label={label}
        title={hint}
        data-holding={holding ? '' : undefined}
        onPointerDown={start}
        onPointerUp={stop}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
        // A long press on a phone would otherwise open the browser's own menu.
        onContextMenu={(event) => event.preventDefault()}
        onClick={(event) => {
          // A click from a pointer was already handled by the hold; detail 0 is a keyboard or
          // assistive-technology press.
          if (event.detail === 0) onPressWithoutHold();
        }}
      >
        {children}
      </button>
      {showHint ? (
        <span className="hold-button__hint" role="status">
          {hint}
        </span>
      ) : null}
    </span>
  );
}
