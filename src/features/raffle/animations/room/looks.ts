import type { StageDesign } from '../../../../lib/theme/eventTheme';
import type { LinearRgb } from '../../../../lib/theme/metal';
import { drawBeads, drawSunburst, type Emblem } from './artwork';

/** The metal's colour raised to a power, and how bright that is; a low power leaves it nearly white. */
type Tint = readonly [power: number, strength: number];

/** What a draw takes from the main screen design it plays in, besides the event's metal. */
export interface RoomLook {
  /** A font family and its weight; the stylesheet comes with the design's own set. */
  lettering: string;
  weight: number;
  /** From the middle of a line down to where its letters stand, in ems, so capitals look centred. */
  baseline: number;
  emblem: Emblem;
  ivory: Tint;
  lacquer: Tint;
  /** The metal's colour as a dark enamel. */
  deep: Tint;
  /** How far the big lamp in front takes on the metal's colour. */
  lamp: number;
  /** The light from behind, which draws a line along the edges of whatever stands before it. */
  rim: number;
  /** That same light where the metal mirrors it. */
  dusk: LinearRgb;
  /** A sun at its calmest and at its brightest. */
  sun: readonly [LinearRgb, LinearRgb];
  /** How clearly the floor mirrors what stands on it. */
  mirror: number;
}

export const LOOKS: Record<StageDesign, RoomLook> = {
  sunburst: {
    lettering: 'Righteous',
    weight: 400,
    baseline: 0.355,
    emblem: drawSunburst,
    ivory: [0.2, 0.92],
    lacquer: [1.4, 0.004],
    deep: [1.7, 0.085],
    lamp: 0.24,
    rim: 0xffa858,
    dusk: [1, 0.42, 0.08],
    sun: [
      [0.85, 0.3, 0.05],
      [2.6, 1.6, 0.7],
    ],
    mirror: 0.3,
  },
  'gold-script': {
    lettering: 'Gupter',
    weight: 500,
    baseline: 0.33,
    emblem: drawBeads,
    ivory: [0.02, 0.92],
    lacquer: [0.05, 0.011],
    deep: [0.8, 0.04],
    lamp: 0.06,
    rim: 0xfff1de,
    dusk: [1, 0.86, 0.68],
    sun: [
      [0.72, 0.42, 0.18],
      [2.4, 1.8, 1.1],
    ],
    mirror: 0.16,
  },
};
