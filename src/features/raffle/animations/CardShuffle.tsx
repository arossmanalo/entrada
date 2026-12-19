import { useEffect, useState } from 'react';
import { useLatest, type RevealProps } from './shared';

const CARDS = 5;
const SWAPS = 12;
/** Swaps speed up from the first to the last, like a dealer warming up. */
const FIRST_SWAP_MS = 560;
const LAST_SWAP_MS = 240;
/** A held beat after the shuffle, before the card turns over. */
const PAUSE_MS = 700;
const CENTER = Math.floor(CARDS / 2);

/** Face-down cards hop over each other faster and faster, then the middle card turns to the winner. */
export function CardShuffle({ winner, onDone }: RevealProps) {
  const done = useLatest(onDone);
  // positions[card] = slot the card sits in
  const [positions, setPositions] = useState(() => Array.from({ length: CARDS }, (_, index) => index));
  const [swapped, setSwapped] = useState<readonly number[]>([]);
  const [swaps, setSwaps] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const shuffled = swaps >= SWAPS;

  useEffect(() => {
    if (flipped) {
      const timer = setTimeout(() => done.current(), 1800);
      return () => clearTimeout(timer);
    }
    if (shuffled) {
      const timer = setTimeout(() => setFlipped(true), PAUSE_MS);
      return () => clearTimeout(timer);
    }
    const progress = swaps / SWAPS;
    const delay = swaps === 0 ? 800 : Math.round(FIRST_SWAP_MS - (FIRST_SWAP_MS - LAST_SWAP_MS) * progress);
    const timer = setTimeout(() => {
      const a = Math.floor(Math.random() * CARDS);
      let b = Math.floor(Math.random() * (CARDS - 1));
      if (b >= a) b += 1;
      setPositions((current) => current.map((slot) => (slot === a ? b : slot === b ? a : slot)));
      setSwapped([a, b]);
      setSwaps((count) => count + 1);
    }, delay);
    return () => clearTimeout(timer);
  }, [swaps, shuffled, flipped, done]);

  return (
    <div className={`cards${shuffled && !flipped ? ' cards--held' : ''}`} aria-hidden="true">
      {positions.map((slot, card) => {
        const isPick = flipped && slot === CENTER;
        // Two keyframe names that do the same thing, so each new swap restarts the hop.
        const hop = !shuffled && swapped.includes(slot) ? ` cards__card--hop${swaps % 2}` : '';
        return (
          <div
            key={card}
            className={`cards__card${hop}${isPick ? ' cards__card--pick' : ''}${flipped && !isPick ? ' cards__card--rest' : ''}`}
            style={{ translate: `calc(${slot - CENTER} * (var(--card-w) + var(--card-gap))) 0` }}
          >
            <div className="cards__inner">
              <div className="cards__back" />
              <div className="cards__front">{isPick ? winner : ''}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
