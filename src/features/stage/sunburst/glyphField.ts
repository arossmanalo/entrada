/** Digits are drawn this tall in their square, leaving the field room to spread around them. */
export const CAP_SHARE = 0.62;
const SIZE = 640;
const CHANNELS = 4;
const FAR = 1e20;

/** One pass of the exact distance transform (Felzenszwalb and Huttenlocher) along a line. */
function transformLine(values: Float32Array): Float32Array {
  const n = values.length;
  const at = (index: number) => values[index] ?? FAR;
  const result = new Float32Array(n);
  const parabola = new Int32Array(n);
  const edge = new Float32Array(n + 1);
  let k = 0;
  edge[0] = -FAR;
  edge[1] = FAR;
  for (let i = 1; i < n; i++) {
    const crossing = () => {
      const r = parabola[k] ?? 0;
      return (at(i) + i * i - at(r) - r * r) / (2 * i - 2 * r);
    };
    let cross = crossing();
    while (k > 0 && cross <= (edge[k] ?? 0)) {
      k--;
      cross = crossing();
    }
    k++;
    parabola[k] = i;
    edge[k] = cross;
    edge[k + 1] = FAR;
  }
  k = 0;
  for (let i = 0; i < n; i++) {
    while ((edge[k + 1] ?? FAR) < i) k++;
    const r = parabola[k] ?? 0;
    result[i] = (i - r) ** 2 + at(r);
  }
  return result;
}

/** Squared distance to the nearest zero, over the whole square. */
function transform(grid: Float32Array): void {
  const line = new Float32Array(SIZE);
  for (let x = 0; x < SIZE; x++) {
    for (let y = 0; y < SIZE; y++) line[y] = grid[y * SIZE + x] ?? FAR;
    const done = transformLine(line);
    for (let y = 0; y < SIZE; y++) grid[y * SIZE + x] = done[y] ?? 0;
  }
  for (let y = 0; y < SIZE; y++) {
    grid.set(transformLine(grid.slice(y * SIZE, (y + 1) * SIZE)), y * SIZE);
  }
}

/** A running average along rows (step 1) or columns (step SIZE), so curves shade smoothly. */
function soften(field: Float32Array, step: 1 | typeof SIZE, radius: number): Float32Array {
  const result = new Float32Array(field.length);
  const across = step === 1 ? SIZE : 1;
  for (let line = 0; line < SIZE; line++) {
    const start = line * across;
    const at = (index: number) => field[start + Math.min(SIZE - 1, Math.max(0, index)) * step] ?? 0;
    let sum = 0;
    for (let k = -radius; k <= radius; k++) sum += at(k);
    for (let i = 0; i < SIZE; i++) {
      result[start + i * step] = sum / (2 * radius + 1);
      sum += at(i + radius + 1) - at(i - radius);
    }
  }
  return result;
}

export interface GlyphField {
  size: number;
  /** Signed distance to each digit's outline, one digit per channel, in cap heights. */
  data: Float32Array;
  /** Each digit's width in cap heights. */
  widths: number[];
}

/**
 * Turns up to four digits into distance fields, from which the shader builds solid numerals.
 * The font has to be loaded first. Returns null where canvas text can't be read back.
 */
export function glyphField(digits: string, family: string): GlyphField | null {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;

  const data = new Float32Array(SIZE * SIZE * CHANNELS);
  const widths: number[] = [];
  const cap = CAP_SHARE * SIZE;
  [...digits].slice(0, CHANNELS).forEach((digit, channel) => {
    context.font = `400 100px "${family}"`;
    const trial = context.measureText(digit);
    const px = (100 * cap) / (trial.actualBoundingBoxAscent + trial.actualBoundingBoxDescent);
    context.font = `400 ${px}px "${family}"`;
    const box = context.measureText(digit);
    context.clearRect(0, 0, SIZE, SIZE);
    context.fillText(
      digit,
      SIZE / 2 - (box.actualBoundingBoxRight - box.actualBoundingBoxLeft) / 2,
      SIZE / 2 + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2,
    );
    widths.push((box.actualBoundingBoxRight + box.actualBoundingBoxLeft) / cap);

    const pixels = context.getImageData(0, 0, SIZE, SIZE).data;
    const outside = new Float32Array(SIZE * SIZE);
    const inside = new Float32Array(SIZE * SIZE);
    for (let i = 0; i < SIZE * SIZE; i++) {
      const cover = (pixels[i * 4 + 3] ?? 0) / 255;
      outside[i] = cover >= 1 ? 0 : cover <= 0 ? FAR : Math.max(0, 0.5 - cover) ** 2;
      inside[i] = cover <= 0 ? 0 : cover >= 1 ? FAR : Math.max(0, cover - 0.5) ** 2;
    }
    transform(outside);
    transform(inside);
    let field: Float32Array = new Float32Array(SIZE * SIZE);
    for (let i = 0; i < field.length; i++) {
      field[i] = (Math.sqrt(outside[i] ?? 0) - Math.sqrt(inside[i] ?? 0)) / cap;
    }
    const radius = Math.round(SIZE / 160);
    for (let pass = 0; pass < 3; pass++) field = soften(soften(field, 1, radius), SIZE, radius);
    // The shader's y runs upwards.
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        data[((SIZE - 1 - y) * SIZE + x) * CHANNELS + channel] = field[y * SIZE + x] ?? 0;
      }
    }
  });
  return { size: SIZE, data, widths };
}
