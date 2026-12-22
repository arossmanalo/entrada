import { metalShade, type LinearRgb } from '../../../lib/theme/metal';
import { seededRandom } from '../../raffle/animations/room/motion';

type Point = readonly [number, number];

/** A trail of gold dust, in pixels of a 1920 by 1080 picture. */
interface Trail {
  path: readonly Point[];
  grains: number;
  /** How far the grains stray from the path. */
  spread: number;
}

/** How far a trail runs on past both sides, for screens wider than 16:9 and for its slow drift. */
export const DUST_MARGIN = 280;
export const DUST_WIDTH = 1920 + DUST_MARGIN * 2;

export type DustName = 'rise' | 'low' | 'valley' | 'haze';

/** The trails run up to the right, stay low under the games, or lift at both ends around a name. */
const TRAILS: Record<DustName, { trails: readonly Trail[]; haze: number }> = {
  rise: {
    trails: [
      { path: [[-280, 960], [180, 1040], [430, 1060], [700, 985], [980, 1010], [1220, 930], [1420, 880], [1700, 800], [2200, 660]], grains: 25000, spread: 95 },
      { path: [[-280, 800], [120, 950], [330, 1030], [620, 1065]], grains: 7000, spread: 120 },
    ],
    haze: 300,
  },
  low: {
    trails: [
      { path: [[-280, 1060], [400, 1085], [900, 1070], [1250, 1020], [1500, 900], [1720, 870], [2200, 680]], grains: 23000, spread: 60 },
    ],
    haze: 160,
  },
  valley: {
    trails: [
      { path: [[-280, 800], [200, 980], [500, 1050], [900, 1030], [1250, 990], [1500, 870], [1750, 800], [2200, 600]], grains: 30000, spread: 110 },
    ],
    haze: 300,
  },
  haze: { trails: [], haze: 900 },
};

/** The dust's own mix of golds, deep to pale: a power and a strength of the metal for each. */
const GOLDS = [[1.1, 0.25], [1, 0.38], [0.75, 0.55], [0.5, 0.64], [0.35, 0.66], [1.1, 0.15], [0.85, 0.46]] as const;

function along(path: readonly Point[], t: number): Point {
  const last = path.length - 1;
  const from = Math.min(last - 1, Math.floor(t * last));
  const f = t * last - from;
  const at = (index: number): Point => path[Math.min(last, Math.max(0, index))] ?? [0, 0];
  const [a, b, c, d] = [at(from - 1), at(from), at(from + 1), at(from + 2)];
  const curve = (axis: 0 | 1) =>
    0.5 *
    (2 * b[axis] +
      (c[axis] - a[axis]) * f +
      (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * f * f +
      (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * f ** 3);
  return [curve(0), curve(1)];
}

/** Smooth noise from 0 to 1, for dust that gathers in places. */
function noise(x: number): number {
  const at = (index: number) => {
    const value = Math.sin(index * 127.1) * 43758.5453;
    return value - Math.floor(value);
  };
  const whole = Math.floor(x);
  const f = x - whole;
  const ease = f * f * (3 - 2 * f);
  return at(whole) * (1 - ease) + at(whole + 1) * ease;
}

/** Paints one of the trails onto a canvas DUST_WIDTH wide. The same grains land in the same places every time. */
export function paintDust(pen: CanvasRenderingContext2D, name: DustName, metal: LinearRgb): void {
  const random = seededRandom(name.length * 97 + 7);
  const scatter = () => (random() + random() + random() + random() + random() + random() - 3) / 1.7;
  const golds = GOLDS.map(([power, strength]) => metalShade(metal, power, strength));
  const grain = (x: number, y: number, radius: number, faintest: number) => {
    pen.globalAlpha = faintest + random() * 0.5;
    pen.fillStyle = golds[Math.floor(random() * golds.length)] ?? '#c9a65a';
    pen.beginPath();
    pen.arc(x + DUST_MARGIN, y, radius, 0, Math.PI * 2);
    pen.fill();
  };
  const { trails, haze } = TRAILS[name];
  trails.forEach(({ path, grains, spread }, index) => {
    const seed = 3 + index * 6;
    for (let i = 0; i < grains; i++) {
      const t = random();
      if (random() > noise(t * 14 + seed) * noise(t * 37 + seed * 3) * 2.1 + 0.05) continue;
      const [x, y] = along(path, t);
      const fine = random() < 0.72;
      const wave = (noise(t * 22 + seed * 7) - 0.5) * spread * 1.3;
      const stray = scatter() * spread * (fine ? 0.22 : 1.1);
      const large = random() >= 0.93;
      const radius = fine ? 0.5 + random() * 1.1 : large ? 1.8 + random() * random() * 5 : 0.6 + random() * 1.3;
      grain(x + scatter() * (fine ? 7 : spread * 0.5), y + wave + stray, radius, 0.45);
    }
  });
  const top = name === 'haze' ? 0 : 780;
  for (let i = 0; i < haze; i++) {
    const radius = random() < 0.9 ? 0.6 + random() * 1.3 : 2 + random() * 3.4;
    grain(random() * DUST_WIDTH - DUST_MARGIN, top + random() * (1080 - top), radius, 0.3);
  }
}
