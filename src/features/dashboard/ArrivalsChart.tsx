import { useLayoutEffect, useRef, useState } from 'react';
import { countTicks, type Bucket } from '../../lib/stats';
import { formatClock } from '../../lib/time';
import './ArrivalsChart.css';

interface Props {
  buckets: readonly Bucket[];
  minutes: number;
  timeZone: string;
}

const HEIGHT = 200;
const AXIS = 28;
const GAP = 2;
/** Room for the count labels on the left, and so the last time label isn't cut off. */
const LEFT = 32;
const RIGHT = 8;
/** The narrowest room a time label needs under the bars. */
const LABEL_ROOM = 80;
/** Headroom so the top count label isn't cut off. */
const TOP = 12;

/** Check-ins per time window: one series, one colour, hover a bar for its count. */
export function ArrivalsChart({ buckets, minutes, timeZone }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(720);

  // Drawn at the size it's shown, so the labels stay readable on a phone instead of shrinking.
  useLayoutEffect(() => {
    const plot = plotRef.current;
    if (!plot) return;
    const fit = () => setRoom(plot.clientWidth);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(plot);
    return () => observer.disconnect();
  }, []);

  const max = Math.max(1, ...buckets.map((bucket) => bucket.count));
  const { top, ticks } = countTicks(max);
  const width = Math.max(240, room - LEFT - RIGHT);
  const fullWidth = LEFT + width + RIGHT;
  const barWidth = width / buckets.length;
  const yOf = (count: number) => HEIGHT - (count / top) * (HEIGHT - TOP);
  const labelEvery = Math.ceil(buckets.length / Math.max(1, Math.floor(width / LABEL_ROOM)));
  const label = (bucket: Bucket) => formatClock(new Date(bucket.start).toISOString(), timeZone);
  const hovered = hover === null ? null : buckets[hover];

  return (
    <figure className="arrivals-chart">
      <figcaption className="arrivals-chart__caption">
        Guests checking in per {minutes} minutes · busiest {max}
      </figcaption>
      <div ref={plotRef} className="arrivals-chart__plot">
        <svg
          viewBox={`0 0 ${fullWidth} ${HEIGHT + AXIS}`}
          role="img"
          aria-label={`Check-ins per ${minutes} minutes`}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              {tick > 0 ? (
                <line x1={LEFT} x2={LEFT + width} y1={yOf(tick)} y2={yOf(tick)} className="arrivals-chart__grid" />
              ) : null}
              <text x={LEFT - 8} y={yOf(tick) + 4} textAnchor="end" className="arrivals-chart__tick">
                {tick}
              </text>
            </g>
          ))}
          <line x1={LEFT} x2={LEFT + width} y1={HEIGHT} y2={HEIGHT} className="arrivals-chart__baseline" />
          {buckets.map((bucket, index) => {
            const barHeight = HEIGHT - yOf(bucket.count);
            const x = LEFT + index * barWidth + GAP / 2;
            const w = Math.max(1, barWidth - GAP);
            const r = Math.min(4, w / 2, barHeight);
            const y = HEIGHT - barHeight;
            return (
              <g key={bucket.start} onMouseEnter={() => setHover(index)} onMouseLeave={() => setHover(null)}>
                {bucket.count > 0 ? (
                  <path
                    className={`arrivals-chart__bar${hover === index ? ' arrivals-chart__bar--on' : ''}`}
                    d={`M${x},${HEIGHT} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${HEIGHT} Z`}
                  />
                ) : null}
                <rect
                  x={LEFT + index * barWidth}
                  y={0}
                  width={barWidth}
                  height={HEIGHT}
                  className="arrivals-chart__hit"
                />
                {index % labelEvery === 0 ? (
                  <text
                    x={Math.min(x + w / 2, LEFT + width)}
                    y={HEIGHT + 18}
                    // Centred under its bar, but kept inside the chart at the right-hand end.
                    textAnchor={x + w / 2 > LEFT + width - 28 ? 'end' : 'middle'}
                    className="arrivals-chart__tick"
                  >
                    {label(bucket)}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
        {hovered && hover !== null ? (
          <div
            className="arrivals-chart__tooltip"
            style={{ left: `${((LEFT + (hover + 0.5) * barWidth) / fullWidth) * 100}%` }}
            role="status"
          >
            <strong className="tabular">{hovered.count}</strong> from {label(hovered)}
          </div>
        ) : null}
      </div>
      <details className="arrivals-chart__table">
        <summary>Show as a table</summary>
        <table className="table">
          <thead>
            <tr>
              <th>From</th>
              <th className="num">Check-ins</th>
            </tr>
          </thead>
          <tbody>
            {buckets.map((bucket) => (
              <tr key={bucket.start}>
                <td>{label(bucket)}</td>
                <td className="num">{bucket.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
