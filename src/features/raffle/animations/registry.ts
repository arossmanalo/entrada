import type { AnimationId } from '../../../lib/raffle/animationChoice';

export interface AnimationInfo {
  name: string;
  description: string;
}

/** What each draw is called in the admin. The draws themselves load only where they play. */
export const ANIMATIONS: Record<AnimationId, AnimationInfo> = {
  'slot-reel': { name: 'Slot reels', description: 'Reels stop one by one and spell the name.' },
  'prize-wheel': { name: 'Prize wheel', description: 'A wheel of names spins to a stop.' },
  'raffle-drum': { name: 'Raffle drum', description: 'A ticket flies out of a turning drum.' },
  'split-flap': { name: 'Departures board', description: 'Letters flip and lock in out of order.' },
  elimination: { name: 'Last one standing', description: 'Names topple until one is left.' },
  'card-shuffle': { name: 'Card shuffle', description: 'Cards change places, then turn over.' },
  'lotto-balls': { name: 'Lotto balls', description: 'Balls dance on air and one is blown out.' },
  typewriter: { name: 'Typewriter', description: 'Names are typed and struck out until one stays.' },
  'scratch-card': { name: 'Scratch card', description: 'A coin scrapes gold foil off the name.' },
  'marble-drop': { name: 'Marble drop', description: 'A marble falls through pegs onto a name.' },
  'glass-wall': { name: 'Glass wall', description: 'Panes of names shatter until one is whole.' },
  orbit: { name: 'Orbit', description: 'Names circle a sun that flings them out.' },
  'star-lock': { name: 'Constellation', description: 'A sight sweeps the stars and locks on to one.' },
  'record-crate': { name: 'Record crate', description: 'Flips past the right record, then back to it.' },
  'claw-machine': { name: 'Claw machine', description: 'A claw lets capsules slip, then lifts one out.' },
  'shrinking-ring': { name: 'Shrinking arena', description: 'Names knock about as the floor falls away.' },
  'frequency-lock': { name: 'Frequency lock', description: 'A needle tunes across names until one rings.' },
  'sealed-envelope': { name: 'Sealed envelope', description: 'Gusts clear the envelopes; the last one opens.' },
};
