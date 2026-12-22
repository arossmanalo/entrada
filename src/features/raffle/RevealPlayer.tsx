import { useCallback, useEffect, useReducer } from 'react';
import { useLatest } from '../../hooks/useLatest';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import type { AnimationId } from '../../lib/raffle/animationChoice';
import { DRAW_SECONDS } from '../../lib/raffle/drawLength';
import { FitText } from '../stage/FitText';
import { DrawStage } from './animations/DrawStage';
import { PlainReveal } from './animations/PlainReveal';
import './RevealPlayer.css';

interface Props {
  animation: AnimationId;
  winner: string;
  names: readonly string[];
  /** How long the draw plays, announcement not included. */
  seconds?: number;
  /** The prize, announced before the draw starts; without it the draw starts straight away. */
  announce?: string;
  onDone: () => void;
}

/** The announcement holds long enough to read from the back of a hall. */
const INTRO_MS = 2400;
/** A draw not ready by now, on a slow connection or laptop, gives way to the plain one. */
const READY_MS = 7000;
/** With reduced motion the name simply fades in, and stays this long before the winner card. */
const STILL_MS = 1200;

interface Show {
  introOver: boolean;
  ready: boolean;
  plain: boolean;
  /** On the page's clock. The draw and the player both count from here. */
  startedAt: number | null;
}

type Cue = { type: 'introOver' | 'ready' | 'failed'; now: number };

/** The draw starts once it has been announced and there is something ready to play. */
function direct(show: Show, { type, now }: Cue): Show {
  const next = {
    ...show,
    introOver: show.introOver || type === 'introOver',
    ready: show.ready || type === 'ready',
    plain: show.plain || type === 'failed',
  };
  const starts = next.startedAt === null && next.introOver && (next.ready || next.plain);
  return starts ? { ...next, startedAt: now } : next;
}

/** One draw as a short stage show: the prize is announced, then the draw plays to its end. */
export function RevealPlayer(props: Props) {
  return useReducedMotion() ? <StillReveal {...props} /> : <MovingReveal {...props} />;
}

function StillReveal({ winner, onDone }: Props) {
  const done = useLatest(onDone);
  useEffect(() => {
    const timer = setTimeout(() => done.current(), STILL_MS);
    return () => clearTimeout(timer);
  }, [done]);
  return (
    <div className="reveal" aria-hidden="true">
      <FitText className="reveal__name" text={winner} aspect={3.4} />
    </div>
  );
}

function MovingReveal({ animation, winner, names, seconds = DRAW_SECONDS.usual, announce, onDone }: Props) {
  const done = useLatest(onDone);
  const [show, cue] = useReducer(direct, {
    introOver: announce === undefined,
    ready: false,
    plain: false,
    startedAt: null,
  });
  const { ready, startedAt } = show;

  useEffect(() => {
    const timer = setTimeout(() => cue({ type: 'introOver', now: performance.now() }), INTRO_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => cue({ type: 'failed', now: performance.now() }), READY_MS);
    return () => clearTimeout(timer);
  }, [ready]);

  // A timer rather than the last frame: it also ends the draw in a window nobody can see.
  useEffect(() => {
    if (startedAt === null) return;
    const left = startedAt + seconds * 1000 - performance.now();
    const timer = setTimeout(() => done.current(), left);
    return () => clearTimeout(timer);
  }, [startedAt, seconds, done]);

  const onReady = useCallback(() => cue({ type: 'ready', now: performance.now() }), []);
  const onFail = useCallback(() => cue({ type: 'failed', now: performance.now() }), []);

  return (
    <div className="reveal" aria-hidden="true">
      {show.plain ? (
        <PlainReveal winner={winner} names={names} seconds={seconds} startedAt={startedAt} />
      ) : (
        <DrawStage
          animation={animation}
          winner={winner}
          names={names}
          seconds={seconds}
          startedAt={startedAt}
          onReady={onReady}
          onFail={onFail}
        />
      )}
      {announce === undefined ? null : (
        <div className="reveal__intro" data-over={startedAt === null ? undefined : ''}>
          <FitText className="reveal__name" text={announce} aspect={3.4} />
          <p>Now drawing</p>
        </div>
      )}
    </div>
  );
}
