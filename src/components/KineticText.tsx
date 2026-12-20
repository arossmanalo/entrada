import { Fragment } from 'react';
import './KineticText.css';

type Effect = 'flip' | 'rise';

/** The whole line takes at most about this long to start, however many letters it has. */
const MAX_SPREAD_MS = 900;
const STEP_MS = 38;

/**
 * Text whose letters arrive one after another: 'flip' turns each letter down into place like a
 * card, 'rise' springs each up from below. It plays when the text first appears, so give it a
 * key to replay it for new text. Screen readers get the plain text; words never break apart.
 */
export function KineticText({
  text,
  effect = 'flip',
  delayMs = 0,
  className,
}: {
  text: string;
  effect?: Effect;
  delayMs?: number;
  className?: string;
}) {
  const words = text.split(' ');
  const letterCount = text.replace(/ /g, '').length;
  const step = Math.min(STEP_MS, MAX_SPREAD_MS / Math.max(1, letterCount));
  const starts = words.map((_, wordIndex) => words.slice(0, wordIndex).join('').length);
  return (
    <span className={`kinetic kinetic--${effect}${className ? ` ${className}` : ''}`}>
      <span className="visually-hidden">{text}</span>
      {words.map((word, wordIndex) => (
        <Fragment key={wordIndex}>
          {/* A real space between words, so a wrapped line doesn't start indented. */}
          {wordIndex > 0 ? ' ' : null}
          <span className="kinetic__word" aria-hidden="true">
            {[...word].map((letter, letterIndex) => (
              <span
                key={letterIndex}
                className="kinetic__letter"
                style={{ animationDelay: `${Math.round(delayMs + ((starts[wordIndex] ?? 0) + letterIndex) * step)}ms` }}
              >
                {letter}
              </span>
            ))}
          </span>
        </Fragment>
      ))}
    </span>
  );
}
