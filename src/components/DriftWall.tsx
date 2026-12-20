import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { driftColumns } from '../lib/driftColumns';
import './DriftWall.css';

/**
 * A tilted wall of image columns drifting up and down at slightly different speeds.
 * Adapted from React Bits' DriftWall for a display screen: no pointer parallax or hover
 * lift, since nobody touches the projector, and it holds still under reduced motion.
 */

export interface DriftWallItem {
  /** Stable id, so tiles keep their place when the list grows. */
  id: string;
  image: string;
}

interface Props {
  items: readonly DriftWallItem[];
  /** Describes the whole wall; the tiles repeat, so they are not described one by one. */
  label: string;
  columns?: number;
  tileWidth?: number;
  tileHeight?: number;
  gap?: number;
  radius?: number;
  /** Pitch, yaw and roll of the wall, in degrees. */
  tilt?: number;
  turn?: number;
  roll?: number;
  perspective?: number;
  /** How far the wall sits back from the viewer, in pixels. */
  depth?: number;
  /** Base drift in pixels per second; columns alternate direction around it. */
  speed?: number;
  direction?: 'up' | 'down';
  /** How much column speeds differ from each other, 0 to 1. */
  variance?: number;
  /** Strength of the edge dissolve, 0 to 1. */
  fade?: number;
}

/** Below this many photos per column, every column gets its own shuffled mix of all of them. */
const MIN_PER_COLUMN = 6;

/** A fixed spread of speeds per column, so the wall looks the same on every load. */
function columnFactor(index: number, variance: number): number {
  const pseudo = ((index * 0.6180339887 + 0.35) % 1) * 2 - 1;
  return 1 + variance * pseudo;
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}

export function DriftWall({
  items,
  label,
  columns = 5,
  tileWidth = 200,
  tileHeight = 132,
  gap = 18,
  radius = 14,
  tilt = 16,
  turn = -14,
  roll = 0,
  perspective = 1200,
  depth = 120,
  speed = 42,
  direction = 'up',
  variance = 0.45,
  fade = 0.6,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const trackRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [containerHeight, setContainerHeight] = useState(600);
  const reduced = useReducedMotion();

  const columnItems = useMemo(() => driftColumns(items, columns, MIN_PER_COLUMN, (item) => item.id), [items, columns]);

  // Each column repeats its tiles enough times to cover the screen at every point of its
  // loop. The strip is centred and slides up by as much as one copy before wrapping, so it
  // needs the visible height (generous, for the tilt and zoom) plus a copy at each end.
  const columnMeta = useMemo(() => {
    const unit = tileHeight + gap;
    return columnItems.map((column) => {
      const copyHeight = Math.max(unit, column.length * unit);
      const copies = Math.ceil((containerHeight * 1.8) / copyHeight) + 3;
      return { copyHeight, copies };
    });
  }, [columnItems, tileHeight, gap, containerHeight]);

  const velocities = useMemo(() => {
    const sign = direction === 'up' ? 1 : -1;
    return columnItems.map((_, index) => speed * columnFactor(index, variance) * sign * (index % 2 === 0 ? 1 : -1));
  }, [columnItems, speed, direction, variance]);

  // Sizes go in as CSS variables, set on the element so no style object needs casting.
  useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const vars: Record<string, string> = {
      '--dw-tile-w': `${tileWidth}px`,
      '--dw-tile-h': `${tileHeight}px`,
      '--dw-gap': `${gap}px`,
      '--dw-radius': `${radius}px`,
      '--dw-perspective': `${perspective}px`,
      '--dw-edge': `${Math.max(0, (1 - fade) * 100)}%`,
      '--dw-plane': `translate(-50%, -50%) scale(1.18) rotateX(${tilt}deg) rotateY(${turn}deg) rotateZ(${roll}deg) translateZ(${-depth}px)`,
    };
    for (const [name, value] of Object.entries(vars)) element.style.setProperty(name, value);
  }, [tileWidth, tileHeight, gap, radius, perspective, fade, tilt, turn, roll, depth]);

  useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setContainerHeight(entry?.contentRect.height || 600));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    // Columns start part way through their loop so the rows don't line up.
    const offsets = columnMeta.map((meta, index) => meta.copyHeight * ((index * 0.37) % 1));
    const place = () => {
      offsets.forEach((offset, index) => {
        const track = trackRefs.current[index];
        if (track) track.style.transform = `translate3d(0, ${-offset}px, 0)`;
      });
    };
    if (reduced) {
      place();
      return;
    }
    let frame = 0;
    let last: number | null = null;
    const step = (now: number) => {
      // Capped, so a tab coming back from the background doesn't jump.
      const seconds = last === null ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      offsets.forEach((offset, index) => {
        const meta = columnMeta[index];
        if (!meta) return;
        const next = offset + (velocities[index] ?? 0) * seconds;
        offsets[index] = ((next % meta.copyHeight) + meta.copyHeight) % meta.copyHeight;
      });
      place();
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [columnMeta, velocities, reduced]);

  return (
    <div ref={containerRef} className="drift-wall" role="img" aria-label={label}>
      <div className="drift-wall__plane">
        {columnItems.map((column, columnIndex) => (
          <div className="drift-wall__col" key={columnIndex}>
            <div
              className="drift-wall__track"
              ref={(element) => {
                trackRefs.current[columnIndex] = element;
              }}
            >
              {Array.from({ length: columnMeta[columnIndex]?.copies ?? 2 }, (_, copy) =>
                column.map((item, index) => (
                  <div className="drift-wall__tile" key={`${copy}-${index}`}>
                    <span className="drift-wall__inner">
                      <img src={item.image} alt="" decoding="async" draggable={false} />
                    </span>
                  </div>
                )),
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
