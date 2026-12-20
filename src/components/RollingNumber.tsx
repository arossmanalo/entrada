import './RollingNumber.css';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * A count whose digits roll to their new value like an odometer when it changes. Each digit is a
 * strip of 0 to 9 moved up or down; separators stay still. The first value shows without
 * rolling. Screen readers get the plain number.
 */
export function RollingNumber({ value, className }: { value: number; className?: string }) {
  const text = value.toLocaleString('en-PH');
  const chars = [...text];
  return (
    <span className={`rolling${className ? ` ${className}` : ''}`}>
      <span className="visually-hidden">{text}</span>
      <span className="rolling__digits" aria-hidden="true">
        {chars.map((char, index) => {
          // Keyed from the right, so the ones column stays the same element as the count grows.
          const key = chars.length - index;
          const digit = DIGITS.indexOf(char);
          if (digit === -1) {
            return (
              <span key={key} className="rolling__static">
                {char}
              </span>
            );
          }
          return (
            <span key={key} className="rolling__column">
              {/* The strip holds ten digits, so each step is a tenth of its height. */}
              <span className="rolling__strip" style={{ transform: `translateY(${digit * -10}%)` }}>
                {DIGITS.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
