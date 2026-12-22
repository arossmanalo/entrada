import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { createSequinPainter, type SequinPainter, type SequinTones } from './sequins';

/** The draught is slow, so 30 frames a second is plenty for a laptop that runs all evening. */
const FRAME_MS = 1000 / 30;

/**
 * The backdrop itself: a wall of sequins in the event's colours, moving as if in a draught.
 * Raising `ripples` sends one gust out across it. It holds still under reduced motion, and
 * where it can't be drawn the plain colour behind it shows instead.
 */
export function SequinWall({
  tones,
  ripples,
  cardRef,
}: {
  tones: SequinTones;
  ripples: number;
  /** The card standing in front, so the wall behind it isn't painted for nothing. */
  cardRef: RefObject<HTMLDivElement | null>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const painterRef = useRef<SequinPainter | null>(null);
  const tonesRef = useRef(tones);
  const rippledAt = useRef<number | null>(null);
  const reduced = useReducedMotion();

  const paint = useCallback(
    (now: number) => {
      const card = cardRef.current;
      painterRef.current?.paint(reduced ? 0 : now, reduced ? null : rippledAt.current, {
        left: card?.offsetLeft ?? 0,
        top: card?.offsetTop ?? 0,
        width: card?.offsetWidth ?? 0,
        height: card?.offsetHeight ?? 0,
      });
    },
    [reduced, cardRef],
  );

  useEffect(() => {
    if (ripples > 0) rippledAt.current = performance.now();
  }, [ripples]);

  // The theme page changes the colours as they are picked, so the wall is recoloured, not rebuilt.
  useEffect(() => {
    tonesRef.current = tones;
    painterRef.current?.setTones(tones);
    paint(performance.now());
  }, [tones, paint]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const setUp = () => {
      painterRef.current = createSequinPainter(canvas);
      painterRef.current?.setTones(tonesRef.current);
    };
    // A laptop switching displays can drop the graphics context; take it back when it returns.
    const onLost = (event: Event) => {
      event.preventDefault();
      painterRef.current = null;
    };
    const onRestored = () => {
      setUp();
      paint(performance.now());
    };
    const observer = new ResizeObserver(() => {
      canvas.width = Math.max(1, canvas.clientWidth);
      canvas.height = Math.max(1, canvas.clientHeight);
      paint(performance.now());
    });
    setUp();
    observer.observe(canvas);
    // Held still, the wall is only repainted when the card in front of it changes size.
    if (reduced && cardRef.current) observer.observe(cardRef.current);
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);

    let frame = 0;
    let last = 0;
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      if (now - last < FRAME_MS - 2) return;
      last = now;
      paint(now);
    };
    if (!reduced) frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      painterRef.current = null;
    };
  }, [paint, reduced, cardRef]);

  return <canvas ref={canvasRef} className="set__wall" aria-hidden="true" />;
}
