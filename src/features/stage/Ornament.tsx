/** The invitation's rule: a line, a diamond and a line, between a scene's headline and the rest. */
export function Ornament() {
  return (
    <span className="ornament" aria-hidden="true">
      <span className="ornament__line" />
      <span className="ornament__diamond" />
      <span className="ornament__line" />
    </span>
  );
}
