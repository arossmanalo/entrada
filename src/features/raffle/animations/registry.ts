import type { ComponentType } from 'react';
import type { AnimationId } from '../../../lib/raffle/animationChoice';
import { CardShuffle } from './CardShuffle';
import { EliminationGrid } from './EliminationGrid';
import { LottoBalls } from './LottoBalls';
import { PrizeWheel } from './PrizeWheel';
import { RaffleDrum } from './RaffleDrum';
import { ScratchCard } from './ScratchCard';
import type { RevealProps } from './shared';
import { SlotReel } from './SlotReel';
import { SplitFlap } from './SplitFlap';
import { Typewriter } from './Typewriter';

export interface AnimationInfo {
  name: string;
  description: string;
  Component: ComponentType<RevealProps>;
}

export const ANIMATIONS: Record<AnimationId, AnimationInfo> = {
  'slot-reel': { name: 'Slot reels', description: 'Reels spell the name part by part.', Component: SlotReel },
  'prize-wheel': { name: 'Prize wheel', description: 'A wheel of names spins to a stop.', Component: PrizeWheel },
  'raffle-drum': { name: 'Raffle drum', description: 'A ticket is pulled from a turning drum.', Component: RaffleDrum },
  'split-flap': { name: 'Departures board', description: 'Letters flip into place.', Component: SplitFlap },
  elimination: { name: 'Last one standing', description: 'Names drop out until one is left.', Component: EliminationGrid },
  'card-shuffle': { name: 'Card shuffle', description: 'Cards shuffle and one flips over.', Component: CardShuffle },
  'lotto-balls': { name: 'Lotto balls', description: 'Numbered balls mix and one rolls out.', Component: LottoBalls },
  typewriter: { name: 'Typewriter', description: 'Names roll by, then the winner is typed.', Component: Typewriter },
  'scratch-card': { name: 'Scratch card', description: 'A foil panel is scratched away.', Component: ScratchCard },
};
