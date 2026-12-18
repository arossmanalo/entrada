import { useEffect, useState } from 'react';
import type { AnimationId } from '../../lib/raffle/animationChoice';
import { FadeReveal } from './animations/FadeReveal';
import { ANIMATIONS } from './animations/registry';
import './animations/animations.css';

interface Props {
  animation: AnimationId;
  winner: string;
  names: readonly string[];
  onDone: () => void;
}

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

/** Plays one reveal animation (or a plain fade under reduced motion). */
export function RevealPlayer({ animation, winner, names, onDone }: Props) {
  const reduced = usePrefersReducedMotion();
  const Component = reduced ? FadeReveal : ANIMATIONS[animation].Component;
  return (
    <div className="reveal-area">
      <Component winner={winner} names={names} onDone={onDone} />
    </div>
  );
}
