import type { AnimationId } from '../../../../lib/raffle/animationChoice';
import type { Cue } from '../../audio/cues';
import { seededRandom } from '../room/motion';
import { withRollCall } from '../room/rollCall';
import { openTheatre, type DrawBuilder, type StageStyle } from '../room/room';
import { cardShuffle } from './cardShuffle';
import { clawMachine } from './clawMachine';
import { frequencyLock } from './frequencyLock';
import { glassWall } from './glassWall';
import { lastStanding } from './lastStanding';
import { lottoBalls } from './lottoBalls';
import { marbleDrop } from './marbleDrop';
import { orbit } from './orbit';
import { prizeWheel } from './prizeWheel';
import { raffleDrum } from './raffleDrum';
import { recordCrate } from './recordCrate';
import { scratchCard } from './scratchCard';
import { sealedEnvelope } from './sealedEnvelope';
import { shrinkingRing } from './shrinkingRing';
import { splitFlap } from './splitFlap';
import { starLock } from './starLock';
import { typewriter } from './typewriter';

/** The draws with names on them start from everyone in the room, and go on with the last few. */
const DRAWS: Record<AnimationId, DrawBuilder> = {
  'prize-wheel': withRollCall(prizeWheel, { stays: 12, leave: 'swirl' }),
  'raffle-drum': raffleDrum,
  'split-flap': splitFlap,
  elimination: withRollCall(lastStanding, { stays: 15, leave: 'topple' }),
  'card-shuffle': withRollCall(cardShuffle, { stays: 5, leave: 'flip' }),
  'lotto-balls': lottoBalls,
  typewriter: withRollCall(typewriter, { stays: 8, shows: 1, leave: 'fall' }),
  'scratch-card': scratchCard,
  'marble-drop': withRollCall(marbleDrop, { stays: 7, leave: 'fall' }),
  'glass-wall': withRollCall(glassWall, { stays: 16, leave: 'shatter', finish: 'lacquer', shape: 1.6, arrived: 0.85 }),
  orbit: withRollCall(orbit, { stays: 12, leave: 'fling' }),
  'star-lock': withRollCall(starLock, { stays: 16, shows: 1, leave: 'shrink' }),
  'record-crate': withRollCall(recordCrate, { stays: 13, leave: 'flip' }),
  'claw-machine': clawMachine,
  'shrinking-ring': withRollCall(shrinkingRing, { stays: 14, leave: 'fling' }),
  'frequency-lock': withRollCall(frequencyLock, { stays: 8, leave: 'topple' }),
  'sealed-envelope': sealedEnvelope,
};

export interface DrawRequest {
  winner: string;
  names: readonly string[];
  seconds: number;
  seed: number;
}

export interface OpenDraw {
  /** What it sounds like, second by second. */
  cues: readonly Cue[];
  resize: (width: number, height: number, sharpness: number) => void;
  /** Moves everything to this second of the draw and paints it. */
  at: (time: number) => void;
  dispose: () => void;
}

/** Sets a draw up on its own see-through canvas, ready to lay over the stage. */
export function openDraw(
  canvas: HTMLCanvasElement,
  style: StageStyle,
  animation: AnimationId,
  { winner, names, seconds, seed }: DrawRequest,
): OpenDraw {
  const theatre = openTheatre(canvas, style);
  // An award's list of names has its winner in it, and any list can repeat a name.
  const others = [...new Set(names)].filter((name) => name !== winner);
  const move = DRAWS[animation](theatre.room, { winner, others, seconds, random: seededRandom(seed) });
  move(0);
  theatre.warmUp();
  return {
    cues: theatre.cues,
    resize: theatre.resize,
    at: (time) => {
      move(time);
      theatre.paint();
    },
    dispose: theatre.dispose,
  };
}
