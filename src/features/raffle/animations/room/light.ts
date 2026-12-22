import {
  DataTexture,
  DataUtils,
  EquirectangularReflectionMapping,
  HalfFloatType,
  LinearFilter,
  PMREMGenerator,
  RGBAFormat,
  type Texture,
  type WebGLRenderer,
} from 'three';
import type { LinearRgb } from '../../../../lib/theme/metal';

const WIDTH = 256;
const HEIGHT = 128;

function smoothstep(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/**
 * The light arriving from one direction, with `dusk` low behind. It is the studio the sunburst's metal mirrors, with its
 * front light split into tall panels: things here turn and tumble, and the dark between the
 * panels is what runs along their edges and makes metal look like metal.
 */
function studio(metal: LinearRgb, dusk: LinearRgb, x: number, y: number, z: number): [number, number, number] {
  const base = 0.1 * (0.35 + 0.65 * smoothstep(-0.2, 0.9, y));
  const top = 1.3 * smoothstep(0.72, 0.92, y) * smoothstep(0.25, -0.5, Math.abs(x) - 0.55);
  const rise = 0.12 + 0.88 * smoothstep(-0.3, 0.35, y);
  const panel = (middle: number, half: number) => smoothstep(half, half * 0.35, Math.abs(x - middle));
  const ahead = smoothstep(0.1, 0.45, z) * smoothstep(0.98, 0.6, y);
  const warm = 3.4 * ahead * rise * panel(-0.52, 0.27);
  const pale = 2.5 * ahead * rise * panel(0.5, 0.2);
  const haze = 1.35 * ahead * rise;
  const sides = 2.2 * smoothstep(0.76, 0.9, Math.abs(x)) * smoothstep(-0.12, 0.25, y);
  const sun = 1.8 * smoothstep(0.55, 1, -z) * smoothstep(-0.5, 0.1, y);
  const ceiling = [2.6, 2.1, 1.5] as const;
  const channel = (index: 0 | 1 | 2) =>
    (base + sides) * metal[index] ** 0.75 +
    top * ceiling[index] +
    (warm + haze) * metal[index] ** 0.45 +
    pale * metal[index] ** 0.2 +
    sun * dusk[index];
  return [channel(0), channel(1), channel(2)];
}

/** The studio as a picture for solid things to reflect, sharp or blurred to suit their polish. */
export function studioReflections(renderer: WebGLRenderer, metal: LinearRgb, dusk: LinearRgb): Texture {
  const data = new Uint16Array(WIDTH * HEIGHT * 4);
  for (let row = 0; row < HEIGHT; row += 1) {
    const up = ((row + 0.5) / HEIGHT - 0.5) * Math.PI;
    for (let column = 0; column < WIDTH; column += 1) {
      const around = ((column + 0.5) / WIDTH - 0.5) * 2 * Math.PI;
      const flat = Math.cos(up);
      const light = studio(metal, dusk, Math.cos(around) * flat, Math.sin(up), Math.sin(around) * flat);
      const pixel = (row * WIDTH + column) * 4;
      light.forEach((value, channel) => {
        data[pixel + channel] = DataUtils.toHalfFloat(value);
      });
      data[pixel + 3] = DataUtils.toHalfFloat(1);
    }
  }
  const picture = new DataTexture(data, WIDTH, HEIGHT, RGBAFormat, HalfFloatType);
  picture.mapping = EquirectangularReflectionMapping;
  picture.minFilter = LinearFilter;
  picture.magFilter = LinearFilter;
  picture.needsUpdate = true;
  const blurrer = new PMREMGenerator(renderer);
  const { texture } = blurrer.fromEquirectangular(picture);
  blurrer.dispose();
  picture.dispose();
  return texture;
}
