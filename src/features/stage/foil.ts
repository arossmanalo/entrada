import type { SequinTones } from './sequins';

const TILE = 420;
const FLECKS = 3400;

/** A seeded generator (mulberry32), so the glitter is the same on every screen. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Paints a repeating tile of glitter flecks, as on the printed invitation: mostly paler than
 * the letters they lie on, a few deeper. Returns null where canvas isn't available.
 */
export function glitterTile(tones: SequinTones, seed: number, share: number): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = TILE;
  canvas.height = TILE;
  const context = canvas.getContext('2d');
  if (!context) return Promise.resolve(null);
  const random = seeded(seed);
  for (let i = 0; i < FLECKS * share; i++) {
    const tone = random();
    context.fillStyle = tone < 0.55 ? tones.light : tone < 0.72 ? tones.deep : tones.hot;
    context.globalAlpha = 0.45 + random() * 0.5;
    context.beginPath();
    context.arc(random() * TILE, random() * TILE, 0.7 + random() * 1.9, 0, Math.PI * 2);
    context.fill();
  }
  return new Promise((resolve) => canvas.toBlob(resolve));
}
