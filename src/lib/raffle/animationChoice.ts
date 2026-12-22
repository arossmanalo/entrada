export const ANIMATION_IDS = [
  'slot-reel',
  'prize-wheel',
  'raffle-drum',
  'split-flap',
  'elimination',
  'card-shuffle',
  'lotto-balls',
  'typewriter',
  'scratch-card',
  'marble-drop',
  'glass-wall',
  'orbit',
  'star-lock',
  'record-crate',
  'claw-machine',
  'shrinking-ring',
  'frequency-lock',
  'sealed-envelope',
] as const;

export type AnimationId = (typeof ANIMATION_IDS)[number];

export const SHUFFLE = 'shuffle';

export function isAnimationId(value: string): value is AnimationId {
  return (ANIMATION_IDS as readonly string[]).includes(value);
}

/**
 * The animation to play for a draw. "shuffle" (or an unknown stored value) picks a random
 * one, avoiding the one just played so consecutive draws look different.
 */
export function resolveAnimation(choice: string, previous: AnimationId | null, random: () => number): AnimationId {
  if (isAnimationId(choice)) return choice;
  const options = ANIMATION_IDS.filter((id) => id !== previous);
  return options[Math.floor(random() * options.length)] ?? ANIMATION_IDS[0];
}

/** Up to `count` other names for the animation, with the winner left out. */
export function decoyNames(sample: readonly string[], winner: string, count: number): string[] {
  const unique = [...new Set(sample.filter((name) => name !== winner && name.trim() !== ''))];
  return unique.slice(0, count);
}
