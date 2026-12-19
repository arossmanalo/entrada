import { useCallback, useEffect, useState } from 'react';
import type { AnimationId } from '../../lib/raffle/animationChoice';
import { FadeReveal } from './animations/FadeReveal';
import { ANIMATIONS } from './animations/registry';
import { useLatest } from './animations/shared';
import './animations/animations.css';

interface Props {
  animation: AnimationId;
  winner: string;
  names: readonly string[];
  /** Announced before the draw starts; without it the animation starts straight away. */
  announce?: { eyebrow: string; title: string };
  onDone: () => void;
}

/** The announcement holds long enough to read from the back of a hall. */
const INTRO_MS = 1900;
/** The flash and punch when the winner lands, before the winner card takes over. */
const IMPACT_MS = 650;

type Phase = 'intro' | 'play' | 'impact';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}

/**
 * One draw as a short stage show: the prize is announced, the animation plays under a
 * spotlight, and the landing hits with a flash. Reduced motion gets a plain fade instead.
 */
export function RevealPlayer({ animation, winner, names, announce, onDone }: Props) {
  const reduced = usePrefersReducedMotion();
  const done = useLatest(onDone);
  const [phase, setPhase] = useState<Phase>(() => (announce && !reduced ? 'intro' : 'play'));
  const Component = reduced ? FadeReveal : ANIMATIONS[animation].Component;

  useEffect(() => {
    if (phase === 'play') return;
    const timer = setTimeout(
      () => (phase === 'intro' ? setPhase('play') : done.current()),
      phase === 'intro' ? INTRO_MS : IMPACT_MS,
    );
    return () => clearTimeout(timer);
  }, [phase, done]);

  const landed = useCallback(() => {
    if (reduced) done.current();
    else setPhase('impact');
  }, [reduced, done]);

  return (
    <div className={`reveal-area reveal-area--${phase}`}>
      <div className="reveal-spotlight" aria-hidden="true" />
      {phase === 'intro' ? (
        <div className="reveal-intro" aria-hidden="true">
          <span className="reveal-intro__eyebrow">{announce?.eyebrow}</span>
          <span className="reveal-intro__prize">{announce?.title}</span>
        </div>
      ) : (
        <div className="reveal-show">
          <Component winner={winner} names={names} onDone={landed} />
        </div>
      )}
      {phase === 'impact' ? <div className="reveal-flash" aria-hidden="true" /> : null}
    </div>
  );
}
