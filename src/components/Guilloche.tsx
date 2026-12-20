/** Rings of the rosette, from the centre out. */
const RINGS = [22, 36, 50, 64, 78, 92];
/** Petal ellipses turned around the centre, like a banknote's engraved rosette. */
const PETALS = Array.from({ length: 12 }, (_, index) => index * 15);

/**
 * The engraved fine-line rosette from a banknote, drawn as exact geometry. Purely
 * decorative: it takes the colour of the surrounding text.
 */
export function Guilloche({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="-100 -100 200 200" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="0.45">
        {RINGS.map((radius) => (
          <circle key={radius} r={radius} />
        ))}
        {PETALS.map((angle) => (
          <ellipse key={angle} rx="92" ry="30" transform={`rotate(${angle})`} />
        ))}
        {PETALS.map((angle) => (
          <ellipse key={`inner-${angle}`} rx="50" ry="16" transform={`rotate(${angle + 7.5})`} />
        ))}
      </g>
    </svg>
  );
}
