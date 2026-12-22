import { useEffect, useRef } from 'react';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import type { LinearRgb } from '../../lib/theme/metal';
import { createSunburstPainter, type SunburstPainter } from './sunburst/painter';
import type { StageView } from './sunburst/views';

/** The rays turn so slowly that 30 frames a second is plenty; glides and flares get them all. */
const FRAME_MS = 1000 / 30;
/** Held still, the picture is only checked for changes now and then. */
const STILL_MS = 500;
/** Colours picked by dragging change many times a second; the light waits until they rest. */
const COLOUR_REST_MS = 200;

interface Props {
  metal: LinearRgb;
  view: StageView;
  /** The event's number, set in 3D in front of the sun. */
  digits: string | null;
  family: string;
  /** The share of rays still lit while something counts down. */
  lit: number;
  /** Raise it to send one flare out along the rays. */
  flares: number;
  /** Told when the picture is up, and when the graphics card has dropped it. */
  onPainting: (painting: boolean) => void;
}

/** Stands the number up once its font is in, since the numerals are shaped from the font. */
function standNumber(painter: SunburstPainter, { digits, family }: Props, isCurrent: () => boolean) {
  const stand = () => {
    if (isCurrent()) painter.setNumber(digits, family);
  };
  if (digits === null) stand();
  // Without the font the fallback's digits still beat an empty stage.
  else document.fonts.load(`400 100px "${family}"`, digits).then(stand, stand);
}

/**
 * The backdrop itself: the sun, its rays and the polished floor, drawn live. Where the
 * graphics card can't do it, the flat sunburst behind the canvas stays in view instead.
 */
export function Sunburst(props: Props) {
  const { metal, view, digits, family, lit, flares, onPainting } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const painterRef = useRef<SunburstPainter | null>(null);
  const latest = useRef(props);
  const paintedAt = useRef(0);
  const reduced = useReducedMotion();

  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let up = false;

    const setUp = () => {
      const painter = createSunburstPainter(canvas);
      painterRef.current = painter;
      if (!painter) return;
      const now = latest.current;
      painter.resize(canvas.clientWidth, canvas.clientHeight);
      painter.setMetal(now.metal);
      painter.setView(now.view, 0, true);
      painter.setLit(now.lit, true);
      standNumber(painter, now, () => painterRef.current === painter);
    };
    // A laptop switching displays can drop the graphics context; take it back when it returns.
    const onLost = (event: Event) => {
      event.preventDefault();
      painterRef.current = null;
      up = false;
      onPainting(false);
    };
    const observer = new ResizeObserver(() => {
      painterRef.current?.resize(canvas.clientWidth, canvas.clientHeight);
      paintedAt.current = 0;
    });
    setUp();
    observer.observe(canvas);
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', setUp);

    let frame = 0;
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      const painter = painterRef.current;
      if (!painter) return;
      painter.refine(now);
      const pace = reduced ? STILL_MS : painter.busy(now) ? 0 : FRAME_MS;
      if (now - paintedAt.current < pace - 2) return;
      paintedAt.current = now;
      if (painter.paint(now, reduced) && !up) {
        up = true;
        onPainting(true);
      }
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', setUp);
      painterRef.current?.dispose();
      painterRef.current = null;
    };
  }, [reduced, onPainting]);

  useEffect(() => {
    const timer = setTimeout(() => {
      painterRef.current?.setMetal(metal);
      paintedAt.current = 0;
    }, COLOUR_REST_MS);
    return () => clearTimeout(timer);
  }, [metal]);

  useEffect(() => {
    const painter = painterRef.current;
    if (painter) standNumber(painter, latest.current, () => painterRef.current === painter);
  }, [digits, family]);

  useEffect(() => {
    painterRef.current?.setView(view, performance.now(), reduced);
    paintedAt.current = 0;
  }, [view, reduced]);

  useEffect(() => {
    painterRef.current?.setLit(lit, reduced);
    paintedAt.current = 0;
  }, [lit, reduced]);

  useEffect(() => {
    if (flares > 0) painterRef.current?.flare(performance.now());
  }, [flares]);

  return <canvas ref={canvasRef} className="set__light" aria-hidden="true" />;
}
