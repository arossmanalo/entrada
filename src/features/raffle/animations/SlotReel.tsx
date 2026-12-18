import { useEffect, useMemo, useRef, useState } from 'react';
import { EASE_OUT_STRONG, padNames, pick, useLatest, type RevealProps, useTimers } from './shared';

const STRIP = 26;
const ROW_EM = 1.25;

/** Split a name into at most three reels: first, middle, last. */
function nameParts(name: string): string[] {
  const words = name.split(' ').filter(Boolean);
  if (words.length <= 3) return words;
  return [words[0] ?? '', words.slice(1, -1).join(' '), words[words.length - 1] ?? ''];
}

/** Reels spin and stop one by one, spelling the winner's name part by part. */
export function SlotReel({ winner, names, onDone }: RevealProps) {
  const done = useLatest(onDone);
  const later = useTimers();
  const reelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const target = useMemo(() => nameParts(winner), [winner]);
  const [strips] = useState(() => {
    const decoys = padNames(names, winner, 12).map(nameParts);
    return target.map((part, reel) => {
      const pool = decoys.map((parts) => parts[Math.min(reel, parts.length - 1)] ?? part).filter(Boolean);
      return [...Array.from({ length: STRIP - 1 }, () => pick(pool, part)), part];
    });
  });

  useEffect(() => {
    const animations = reelRefs.current.map((reel, index) =>
      reel?.animate(
        [{ transform: 'translateY(0)' }, { transform: `translateY(-${(STRIP - 1) * ROW_EM}em)` }],
        { duration: 2000 + index * 1100, easing: EASE_OUT_STRONG, fill: 'forwards' },
      ),
    );
    let cancelled = false;
    void Promise.all(animations.map((animation) => animation?.finished))
      .then(() => {
        if (!cancelled) later(() => done.current(), 500);
      })
      .catch(() => undefined); // finished rejects when cancelled on unmount; nothing to do then.
    return () => {
      cancelled = true;
      for (const animation of animations) animation?.cancel();
    };
  }, [strips, done, later]);

  return (
    <div className={`slot${winner.length > 22 ? ' slot--long' : ''}`} aria-hidden="true">
      {strips.map((strip, reel) => (
        <div key={reel} className="slot__window">
          <div
            className="slot__strip"
            ref={(element) => {
              reelRefs.current[reel] = element;
            }}
          >
            {strip.map((word, index) => (
              <span key={index} className="slot__word">
                {word}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
