import {
  AddEquation,
  CanvasTexture,
  Color,
  CustomBlending,
  LinearSRGBColorSpace,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  OneFactor,
  SRGBColorSpace,
  ZeroFactor,
  type Texture,
} from 'three';
import { linesForBox } from '../../../../lib/fitLines';
import type { LinearRgb } from '../../../../lib/theme/metal';
import type { RoomLook } from './looks';

export type Finish = 'ivory' | 'lacquer' | 'deep' | 'gold';

export interface FaceOptions {
  finish: Finish;
  /** Letters keep this far from the edge, in the same units as the size. */
  margin?: number;
  /** A thin line following the edge, this far in. */
  keyline?: number;
  maxLines?: number;
  /** The largest the letters may be, in the same units as the size. */
  largest?: number;
  /** Pixels per unit; raise it for faces that come close. */
  detail?: number;
  /** The most pixels the picture may be across, for one sheet that many parts share. */
  mostPixels?: number;
  /** Paints more on the face before the words, in the face's own units from its middle. */
  decorate?: (pen: CanvasRenderingContext2D, ink: string) => void;
}

export interface Surfaces {
  gold: MeshStandardMaterial;
  /** Gold with a soft brushed finish, for large parts that shouldn't mirror everything. */
  brushed: MeshStandardMaterial;
  lacquer: MeshStandardMaterial;
  ivory: MeshStandardMaterial;
  /** The metal's colour as a dark enamel. */
  deep: MeshStandardMaterial;
  glass: MeshStandardMaterial;
  /** A flat face of one finish with words on it: gold on the dark ones, black on the pale ones. */
  face: (words: string, width: number, height: number, options: FaceOptions) => MeshStandardMaterial;
  /** Words alone, to lay on another part: polished gold, or black for pale parts. */
  words: (
    words: string,
    width: number,
    height: number,
    options: Pick<FaceOptions, 'maxLines' | 'largest' | 'detail'> & { ink: 'gold' | 'black' },
  ) => MeshStandardMaterial;
  /** Writes words as large as the box allows, centred on the pen's origin. */
  write: (
    pen: CanvasRenderingContext2D,
    words: string,
    width: number,
    height: number,
    options?: Pick<FaceOptions, 'maxLines' | 'largest'>,
  ) => void;
  look: RoomLook;
  /** The metal raised to a power, as in the stage's shaders, for lights and one-off parts. */
  tint: (power: number, strength?: number) => Color;
}

/** No picture is painted larger than this, whatever its size and detail. */
const MOST_PIXELS_ACROSS = 2048;
const LINE_HEIGHT = 1.06;

function penFor(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('This browser can’t paint lettering.');
  return pen;
}

/** How much of the studio each finish picks up. Pale parts are lit by the key light instead. */
const STUDIO: Record<Finish, number> = { gold: 1, ivory: 0.4, lacquer: 1, deep: 1 };
/** Black lacquer mirrors faintly, as on the stage's number; full strength would turn it grey. */
const LACQUER_MIRROR = 0.3;

export function createSurfaces(metal: LinearRgb, look: RoomLook, studio: Texture, sharpness: number): Surfaces {
  const tint = (power: number, strength = 1) =>
    new Color().setRGB(
      metal[0] ** power * strength,
      metal[1] ** power * strength,
      metal[2] ** power * strength,
      LinearSRGBColorSpace,
    );
  const colours: Record<Finish, Color> = {
    gold: tint(1),
    ivory: tint(...look.ivory),
    lacquer: tint(...look.lacquer),
    deep: tint(...look.deep),
  };
  const glass = new MeshStandardMaterial({
    color: 0x000000,
    roughness: 0.04,
    metalness: 0,
    transparent: true,
    depthWrite: false,
    envMap: studio,
    envMapIntensity: 0.5,
  });
  // Clear glass only adds what it mirrors, and leaves whatever stands behind it as it is.
  glass.blending = CustomBlending;
  glass.blendEquation = AddEquation;
  glass.blendSrc = OneFactor;
  glass.blendDst = OneFactor;
  glass.blendSrcAlpha = ZeroFactor;
  glass.blendDstAlpha = OneFactor;

  const write: Surfaces['write'] = (pen, words, width, height, { maxLines = 2, largest = Infinity } = {}) => {
    const lines = linesForBox(words, width / height, maxLines);
    pen.font = `${look.weight} 100px ${look.lettering}, sans-serif`;
    const widest = Math.max(1, ...lines.map((line) => pen.measureText(line).width));
    const size = Math.min((width / widest) * 100, height / (lines.length * LINE_HEIGHT), largest);
    // Fonts are set in whole pixels, and a face is measured in units, so the pen is scaled instead.
    const scale = size / 100;
    pen.save();
    pen.scale(scale, scale);
    pen.textAlign = 'center';
    lines.forEach((line, index) => {
      const middle = (index - (lines.length - 1) / 2) * LINE_HEIGHT * 100;
      pen.fillText(line, 0, middle + look.baseline * 100);
    });
    pen.restore();
  };

  const face: Surfaces['face'] = (words, width, height, options) => {
    const { finish, margin = height * 0.14, keyline, maxLines, largest, detail = 230, mostPixels = MOST_PIXELS_ACROSS, decorate } = options;
    const dark = finish === 'lacquer' || finish === 'deep';
    const scale = Math.min(detail, mostPixels / Math.max(width, height));
    const paint = (ground: string, ink: string) => {
      const pen = penFor(width * scale, height * scale);
      pen.fillStyle = ground;
      pen.fillRect(0, 0, pen.canvas.width, pen.canvas.height);
      pen.translate(pen.canvas.width / 2, pen.canvas.height / 2);
      pen.scale(scale, scale);
      pen.fillStyle = ink;
      pen.strokeStyle = ink;
      if (keyline !== undefined) {
        pen.lineWidth = Math.max(0.014, height * 0.012);
        const inset = keyline * 2;
        pen.strokeRect(-width / 2 + keyline, -height / 2 + keyline, width - inset, height - inset);
      }
      decorate?.(pen, ink);
      pen.fillStyle = ink;
      if (words) write(pen, words, width - margin * 2, height - margin * 2, { maxLines, largest });
      const picture = new CanvasTexture(pen.canvas);
      picture.anisotropy = sharpness;
      return picture;
    };
    const css = (colour: Color) => `#${colour.getHexString(SRGBColorSpace)}`;
    const map = paint(css(colours[finish]), dark ? css(colours.gold) : css(colours.lacquer));
    map.colorSpace = SRGBColorSpace;
    // The letters on dark faces are real gold: a second picture says which parts are metal.
    const metalnessMap = dark ? paint('#000', '#fff') : finish === 'gold' ? paint('#fff', '#000') : null;
    return new MeshPhysicalMaterial({
      map,
      metalnessMap,
      envMap: studio,
      envMapIntensity: STUDIO[finish],
      specularIntensity: dark ? LACQUER_MIRROR : 0.5,
      metalness: metalnessMap ? 1 : 0,
      roughness: dark ? 0.28 : finish === 'gold' ? 0.3 : 0.46,
    });
  };

  const words: Surfaces['words'] = (text, width, height, { ink, maxLines, largest, detail = 230 }) => {
    const scale = Math.min(detail, MOST_PIXELS_ACROSS / Math.max(width, height));
    const pen = penFor(width * scale, height * scale);
    pen.translate(pen.canvas.width / 2, pen.canvas.height / 2);
    pen.scale(scale, scale);
    pen.fillStyle = '#fff';
    write(pen, text, width, height, { maxLines, largest });
    const map = new CanvasTexture(pen.canvas);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = sharpness;
    return new MeshStandardMaterial({
      map,
      color: ink === 'gold' ? colours.gold : colours.lacquer,
      envMap: studio,
      envMapIntensity: ink === 'gold' ? 1 : 0.2,
      metalness: ink === 'gold' ? 1 : 0,
      roughness: 0.26,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
  };

  const solid = (finish: Finish, roughness: number) =>
    new MeshPhysicalMaterial({
      color: colours[finish],
      roughness,
      metalness: finish === 'gold' ? 1 : 0,
      specularIntensity: finish === 'ivory' ? 0.5 : finish === 'gold' ? 1 : LACQUER_MIRROR,
      envMap: studio,
      envMapIntensity: STUDIO[finish],
    });

  return {
    gold: solid('gold', 0.17),
    brushed: solid('gold', 0.36),
    lacquer: solid('lacquer', 0.26),
    ivory: solid('ivory', 0.42),
    deep: solid('deep', 0.2),
    glass,
    face,
    words,
    write,
    look,
    tint,
  };
}
