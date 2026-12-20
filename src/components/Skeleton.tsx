import './Skeleton.css';

type Shape = 'list' | 'figures' | 'page';

const LIST_ROWS = [72, 58, 66, 50, 62];

/**
 * Grey shapes in the layout of what's loading, with a slow sheen passing over them, in place of
 * a line of "Loading…" text. Screen readers hear the label.
 */
export function Skeleton({ label, shape = 'list' }: { label: string; shape?: Shape }) {
  return (
    <div className={`skeleton skeleton--${shape}`} role="status">
      <span className="visually-hidden">{label}</span>
      <div aria-hidden="true" className="skeleton__shapes">
        {shape === 'figures' ? (
          <>
            <div className="skeleton__tiles">
              {[0, 1, 2, 3].map((tile) => (
                <span key={tile} className="skeleton__block skeleton__tile" />
              ))}
            </div>
            <span className="skeleton__block skeleton__chart" />
          </>
        ) : null}
        {shape === 'page' ? (
          <>
            <span className="skeleton__block skeleton__title" />
            <span className="skeleton__block skeleton__line" style={{ width: '40%' }} />
            <span className="skeleton__block skeleton__panel" />
          </>
        ) : null}
        {shape === 'list'
          ? LIST_ROWS.map((width, row) => (
              <div key={row} className="skeleton__row">
                <span className="skeleton__block skeleton__line" style={{ width: `${width}%` }} />
                <span className="skeleton__block skeleton__chip" />
              </div>
            ))
          : null}
      </div>
    </div>
  );
}
