import { useState } from 'react';
import type { Bucket } from '../../lib/stats';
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

/** Check-ins per time window: one series, one colour, hover a bar for its count. */
export function ArrivalsChart({ buckets, minutes, timeZone }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...buckets.map((bucket) => bucket.count));
  const width = Math.max(320, buckets.length * 24);
  const barWidth = width / buckets.length;
  const labelEvery = Math.ceil(buckets.length / 8);
  const label = (bucket: Bucket) => formatClock(new Date(bucket.start).toISOString(), timeZone);
  const hovered = hover === null ? null : buckets[hover];

  return (
    <figure className="arrivals-chart">
      <figcaption className="arrivals-chart__caption">
        Check-ins per {minutes} minutes · peak {max}
      </figcaption>
      <div className="arrivals-chart__plot">
        <svg viewBox={`0 0 ${width} ${HEIGHT + AXIS}`} role="img" aria-label={`Check-ins per ${minutes} minutes`}>
          <line x1={0} x2={width} y1={HEIGHT} y2={HEIGHT} className="arrivals-chart__baseline" />
          {buckets.map((bucket, index) => {
            const barHeight = (bucket.count / max) * (HEIGHT - 12);
            const x = index * barWidth + GAP / 2;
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
                <rect x={index * barWidth} y={0} width={barWidth} height={HEIGHT} className="arrivals-chart__hit" />
                {index % labelEvery === 0 ? (
                  <text x={x} y={HEIGHT + 18} className="arrivals-chart__tick">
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
            style={{ left: `${((hover + 0.5) / buckets.length) * 100}%` }}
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
