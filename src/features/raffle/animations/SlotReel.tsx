import { useEffect, useMemo, useRef, useState } from 'react';
import { padNames, pick, useLatest, type RevealProps, useTimers } from './shared';

/** Words that spin past before the winner's; the strip has one more below it. */
const STRIP = 30;
const ROW_EM = 1.25;
/** Stops slightly past the line and settles back, like a real reel. */
const REEL_EASING = 'cubic-bezier(0.14, 0.82, 0.22, 1.04)';

/** Split a name into at most three reels: first, middle, last. */
function nameParts(name: string): string[] {
  const words = name.split(' ').filter(Boolean);
  if (words.length <= 3) return words;
  return [words[0] ?? '', words.slice(1, -1).join(' '), words[words.length - 1] ?? ''];
}

/**
 * Reels spin behind a payline and stop one by one, the last after a held breath, spelling
 * the winner's name part by part.
 */
export function SlotReel({ winner, names, onDone }: RevealProps) {
  const done = useLatest(onDone);
  const later = useTimers();
  const reelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const windowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [stopped, setStopped] = useState(0);
  const target = useMemo(() => nameParts(winner), [winner]);
  const [strips] = useState(() => {
    const decoys = padNames(names, winner, 12).map(nameParts);
    return target.map((part, reel) => {
      const pool = decoys.map((parts) => parts[Math.min(reel, parts.length - 1)] ?? part).filter(Boolean);
      return [...Array.from({ length: STRIP }, () => pick(pool, part)), part, pick(pool, part)];
    });
  });

  useEffect(() => {
    const last = strips.length - 1;
    const animations = reelRefs.current.map((reel, index) => {
      // The winning word sits on the middle row: one row of the strip shows above it.
      const end = `translateY(-${(STRIP - 1) * ROW_EM}em)`;
      const animation = reel?.animate(
        [
          { transform: 'translateY(0)', filter: 'blur(0)' },
          { filter: 'blur(3px)', offset: 0.12 },
          { filter: 'blur(3px)', offset: 0.6 },
          { transform: end, filter: 'blur(0)' },
        ],
        { duration: 2600 + index * 1300 + (index === last ? 900 : 0), easing: REEL_EASING, fill: 'forwards' },
      );
      animation?.finished
        .then(() => {
          setStopped((count) => count + 1);
          windowRefs.current[index]?.animate(
            [{ transform: 'scale(1.07)' }, { transform: 'scale(1)' }],
            { duration: 320, easing: 'cubic-bezier(0.3, 1.6, 0.5, 1)' },
          );
        })
        .catch(() => undefined); // finished rejects when cancelled on unmount; nothing to do then.
      return animation;
    });
    let cancelled = false;
    void Promise.all(animations.map((animation) => animation?.finished))
      .then(() => {
        if (!cancelled) later(() => done.current(), 900);
      })
      .catch(() => undefined); // as above
    return () => {
      cancelled = true;
      for (const animation of animations) animation?.cancel();
    };
  }, [strips, done, later]);

  const allStopped = stopped >= strips.length;

  return (
    <div className={`slot${winner.length > 22 ? ' slot--long' : ''}${allStopped ? ' slot--won' : ''}`} aria-hidden="true">
      <div className="slot__reels">
        {strips.map((strip, reel) => (
          <div
            key={reel}
            className={`slot__window${reel < stopped ? ' slot__window--stopped' : ''}`}
            ref={(element) => {
              windowRefs.current[reel] = element;
            }}
          >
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
    </div>
  );
}
