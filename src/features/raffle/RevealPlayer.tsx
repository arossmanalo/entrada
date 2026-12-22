import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useLatest } from '../../hooks/useLatest';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import type { AnimationId } from '../../lib/raffle/animationChoice';
import { DRAW_SECONDS } from '../../lib/raffle/drawLength';
import { FitText } from '../stage/FitText';
import { GoldWord } from '../stage/script/GoldWord';
import { StageName } from '../stage/StageName';
import { useStageDesign, useStageMood } from '../stage/stageLight';
import { DrawStage } from './animations/DrawStage';
import { PlainReveal } from './animations/PlainReveal';
import { useCelebration } from './useCelebration';
import { WinnerCard } from './WinnerCard';
import './RevealPlayer.css';

interface Props {
  animation: AnimationId;
  winner: string;
  groupLabel?: string | null;
  names: readonly string[];
  prizeName: string;
  /** How long the draw plays, announcement not included. It is settled when the draw begins. */
  seconds?: number;
  /** Shows the prize before the draw starts; without it the draw starts straight away. */
  announce?: boolean;
  claimed?: boolean;
  /** The draw has landed. The player stays on stage as the result until it is taken off. */
  onDone?: () => void;
}

/** The announcement holds long enough to read from the back of a hall. */
const INTRO_MS = 2400;
/** A draw not ready by now, on a slow connection or laptop, gives way to the plain one. */
const READY_MS = 7000;

interface Show {
  introOver: boolean;
  ready: boolean;
  plain: boolean;
  /** On the page's clock. The draw and the player both count from here. */
  startedAt: number | null;
  /** The winner is out. Nothing takes that back, or the draw would play a second time. */
  landed: boolean;
}

type Cue = { type: 'introOver' | 'ready' | 'failed' | 'landed'; now: number };

/** The draw starts once it has been announced and there is something ready to play. */
function direct(show: Show, { type, now }: Cue): Show {
  const next = {
    ...show,
    introOver: show.introOver || type === 'introOver',
    ready: show.ready || type === 'ready',
    plain: show.plain || type === 'failed',
    landed: show.landed || type === 'landed',
  };
  const starts = next.startedAt === null && next.introOver && (next.ready || next.plain);
  return starts ? { ...next, startedAt: now } : next;
}

/**
 * One draw as a short stage show: the prize is announced, the draw plays, and its last picture
 * stays up as the result with the prize beneath it.
 */
export function RevealPlayer(props: Props) {
  return useReducedMotion() ? <StillReveal {...props} /> : <MovingReveal {...props} />;
}

function StillReveal({ winner, groupLabel = null, prizeName, claimed = false, onDone }: Props) {
  const done = useLatest(onDone);
  useEffect(() => done.current?.(), [done]);
  return (
    <div className="reveal reveal--plain">
      <WinnerCard
        name={winner}
        groupLabel={groupLabel}
        prizeName={prizeName}
        status={claimed ? 'claimed' : 'won'}
        celebrate
      />
    </div>
  );
}

function MovingReveal(props: Props) {
  const { animation, winner, groupLabel = null, names, prizeName, announce = false, claimed = false, onDone } = props;
  const ref = useRef<HTMLDivElement>(null);
  const done = useLatest(onDone);
  const design = useStageDesign();
  const [seconds] = useState(props.seconds ?? DRAW_SECONDS.usual);
  const [show, cue] = useReducer(direct, {
    introOver: !announce,
    ready: false,
    plain: false,
    startedAt: null,
    landed: false,
  });
  const { ready, plain, startedAt, landed } = show;
  // The sun rises behind the winner and sets again when they leave the stage.
  useStageMood(landed ? 'triumph' : null);
  useCelebration(ref, landed);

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
    const timer = setTimeout(
      () => {
        cue({ type: 'landed', now: performance.now() });
        done.current?.();
      },
      startedAt + seconds * 1000 - performance.now(),
    );
    return () => clearTimeout(timer);
  }, [startedAt, seconds, done]);

  const onReady = useCallback(() => cue({ type: 'ready', now: performance.now() }), []);
  const onFail = useCallback(() => cue({ type: 'failed', now: performance.now() }), []);

  if (plain && landed) {
    return (
      <div ref={ref} className="reveal reveal--plain" data-played="">
        <WinnerCard
          name={winner}
          groupLabel={groupLabel}
          prizeName={prizeName}
          status={claimed ? 'claimed' : 'won'}
          celebrate={false}
        />
      </div>
    );
  }

  return (
    <div ref={ref} className="reveal">
      {plain ? (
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
      {announce ? (
        <div className="reveal__intro" data-over={startedAt === null ? undefined : ''} aria-hidden="true">
          <StageName className="reveal__name" text={prizeName} aspect={3.4} />
          <p>Now drawing</p>
        </div>
      ) : null}
      {landed ? (
        <div className="reveal__result" role="status">
          <span className="visually-hidden">Winner: {winner}</span>
          <FitText className="reveal__prize" text={prizeName} aspect={18} maxLines={1} />
          <span className="reveal__note">{[groupLabel, claimed ? 'Prize claimed' : null].filter(Boolean).join(', ')}</span>
          {design === 'gold-script' ? <GoldWord text="congratulations" className="reveal__script" /> : null}
        </div>
      ) : null}
    </div>
  );
}
