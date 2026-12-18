import { useEffect } from 'react';
import { useLatest, type RevealProps } from './shared';

/** Used instead of every animation when the device asks for reduced motion. */
export function FadeReveal({ winner, onDone }: RevealProps) {
  const done = useLatest(onDone);
  useEffect(() => {
    const timer = setTimeout(() => done.current(), 1200);
    return () => clearTimeout(timer);
  }, [done]);
  return (
    <div className="fade-reveal" aria-hidden="true">
      <span>{winner}</span>
    </div>
  );
}
