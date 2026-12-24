/**
 * Where the light stands for each kind of scene: the arrivals with the event's number in front
 * of the sun, the games with the sun out to the right of the words, the lights turned down to a
 * sunset behind a name, a draw or a full-width scene, and the sun risen again behind a winner.
 * The entrance sign has two of its own, for a wide and an upright screen: the check-in code
 * stands in front of the sun, and the rays are low enough to read the words over.
 */
export type StageView = 'title' | 'side' | 'show' | 'triumph' | 'sign' | 'sign-tall';

export interface Pose {
  /** The sun's centre and radius, and how far its rays reach, in the shaders' units. */
  x: number;
  y: number;
  radius: number;
  reach: number;
  /** Brightness of the rays with the room, and of the sun. */
  room: number;
  sun: number;
  /** How present the event's number is. */
  number: number;
}

export const POSES: Record<StageView, Pose> = {
  title: { x: 0, y: 1.5, radius: 1.7, reach: 40, room: 1, sun: 1, number: 1 },
  side: { x: 5.1, y: 0.95, radius: 1.6, reach: 3.3, room: 1, sun: 1, number: 0 },
  show: { x: 0, y: 0.25, radius: 1.9, reach: 40, room: 0.32, sun: 0.12, number: 0 },
  triumph: { x: 0, y: 1.55, radius: 2.3, reach: 40, room: 0.5, sun: 0.17, number: 0 },
  sign: { x: 3.36, y: 1.57, radius: 2.7, reach: 40, room: 0.3, sun: 1, number: 0 },
  'sign-tall': { x: 0, y: 2.85, radius: 4.2, reach: 40, room: 0.3, sun: 1, number: 0 },
};

/** How long the light takes to glide from one view to the next. */
export const GLIDE_MS = 1100;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function smooth(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
}

/** The pose part of the way (0 to 1) from one view to another. */
export function poseBetween(from: Pose, to: Pose, progress: number): Pose {
  const t = clamp01(progress);
  const eased = easeInOut(t);
  const lerp = (a: number, b: number) => a + (b - a) * eased;
  // The number is gone before the sun has moved far, and only comes back as it settles.
  const numberAt = to.number < from.number ? smooth(t / 0.4) : smooth((t - 0.5) / 0.5);
  return {
    x: lerp(from.x, to.x),
    y: lerp(from.y, to.y),
    radius: lerp(from.radius, to.radius),
    // By ratio, or rays far longer than the screen would do all their shrinking at the very end.
    reach: from.reach * (to.reach / from.reach) ** eased,
    room: lerp(from.room, to.room),
    sun: lerp(from.sun, to.sun),
    number: from.number + (to.number - from.number) * numberAt,
  };
}

/** The camera, shared with the shaders: where it stands, what it looks at and its focal length. */
export const CAMERA = { y: 1.35, z: 9.6, lookY: 0.82, focal: 1.62 };
export const SUN_Z = -2.88;

/**
 * Where the sun's centre falls on screen, from the middle of the picture, and its radius: all
 * in hundredths of the picture's width, the unit the scenes are laid out in.
 */
export function sunOnScreen({ x, y, radius }: Pose): { right: number; up: number; radius: number } {
  const pitch = Math.atan2(CAMERA.lookY - CAMERA.y, CAMERA.z);
  const away = CAMERA.z - SUN_Z;
  const rise = y - CAMERA.y;
  const depth = away * Math.cos(pitch) + rise * Math.sin(pitch);
  const height = rise * Math.cos(pitch) - away * Math.sin(pitch);
  // The picture is 16:9, so its height is 56.25 hundredths of its width.
  const scale = (CAMERA.focal / depth) * 56.25;
  return { right: x * scale, up: height * scale, radius: radius * scale };
}
