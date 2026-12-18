import { useEffect, useState } from 'react';
import { useLatest, type RevealProps } from './shared';

const CARDS = 5;
const SWAPS = 9;
const SWAP_MS = 380;
const CENTER = Math.floor(CARDS / 2);

/** Face-down cards shuffle, then the middle card flips to show the winner. */
export function CardShuffle({ winner, onDone }: RevealProps) {
  const done = useLatest(onDone);
  // positions[card] = slot the card sits in
  const [positions, setPositions] = useState(() => Array.from({ length: CARDS }, (_, index) => index));
  const [swaps, setSwaps] = useState(0);
  const flipped = swaps >= SWAPS;

  useEffect(() => {
    if (flipped) {
      const timer = setTimeout(() => done.current(), 1600);
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(
      () => {
        setPositions((current) => {
          const a = Math.floor(Math.random() * CARDS);
          let b = Math.floor(Math.random() * (CARDS - 1));
          if (b >= a) b += 1;
          return current.map((slot) => (slot === a ? b : slot === b ? a : slot));
        });
        setSwaps((count) => count + 1);
      },
      swaps === 0 ? 700 : SWAP_MS,
    );
    return () => clearTimeout(timer);
  }, [swaps, flipped, done]);

  return (
    <div className="cards" aria-hidden="true">
      {positions.map((slot, card) => {
        const isPick = flipped && slot === CENTER;
        return (
          <div
            key={card}
            className={`cards__card${isPick ? ' cards__card--pick' : ''}${flipped && !isPick ? ' cards__card--rest' : ''}`}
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
