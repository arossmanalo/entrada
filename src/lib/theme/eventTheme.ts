import { isHexColor } from './color';
import { DEFAULT_FONT, findFont } from './fonts';

/** What the main screen looks like. An event saved before there was a choice has the sunburst. */
export type StageDesign = 'sunburst' | 'gold-script';

/**
 * How the Gold script design shows the event's number: in gold before the name, or in white after
 * it, where it reads on from the name and so keeps its "th".
 */
export type StageNumber = 'gold-left' | 'white-right';

/** The colours and font a preset sets, leaving the main screen's design alone. */
export interface ThemeLook {
  primary: string;
  accent: string;
  background: string;
  surface: string;
  font: string;
}

/** What an event stores in `events.theme`. Everything else is derived. */
export interface EventTheme extends ThemeLook {
  design: StageDesign;
  number: StageNumber;
  /** A few words under the number in the Gold script design; empty for none. */
  line: string;
}

export interface ThemePreset {
  name: string;
  theme: ThemeLook;
}

/** Longer than this no longer fits its place on the main screen. */
export const LINE_MAX = 60;

export const THEME_PRESETS: readonly ThemePreset[] = [
  {
    name: 'Forest ledger',
    theme: { primary: '#1f5c4a', accent: '#d98e2b', background: '#f4f1ea', surface: '#fffdf8', font: 'Schibsted Grotesk' },
  },
  {
    name: 'Night gala',
    theme: { primary: '#d4a64a', accent: '#c8553d', background: '#14161c', surface: '#1f222b', font: 'Playfair Display' },
  },
  {
    name: 'Fiesta',
    theme: { primary: '#d1342f', accent: '#f2b33d', background: '#fff6e8', surface: '#ffffff', font: 'Bricolage Grotesque' },
  },
  {
    name: 'Campus blue',
    theme: { primary: '#1d4e89', accent: '#f0a202', background: '#eef2f7', surface: '#ffffff', font: 'Archivo' },
  },
  {
    name: 'Seaside',
    theme: { primary: '#0f766e', accent: '#f97360', background: '#f1f7f6', surface: '#ffffff', font: 'Lexend' },
  },
  {
    // From the invitation site (rosalie-at-50.vercel.app): its gold, pale gold and Bodoni Moda.
    name: 'Rosalie at 50',
    theme: { primary: '#a8812e', accent: '#f1dfa8', background: '#000000', surface: '#1d1d1f', font: 'Bodoni Moda' },
  },
  {
    name: 'Arcade',
    theme: { primary: '#f2c14e', accent: '#4ecdc4', background: '#101820', surface: '#1b2733', font: 'Bebas Neue' },
  },
];

export const DEFAULT_THEME: EventTheme = {
  ...THEME_PRESETS[0]!.theme,
  design: 'sunburst',
  number: 'gold-left',
  line: 'Eat, laugh, celebrate, and make memories!',
};

function pickColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && isHexColor(value) ? value : fallback;
}

/** Validate a theme read from the database; bad or missing fields fall back to the default. */
export function parseEventTheme(value: unknown): EventTheme {
  const input = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const font = typeof input.font === 'string' && findFont(input.font) ? input.font : DEFAULT_FONT;
  return {
    primary: pickColor(input.primary, DEFAULT_THEME.primary),
    accent: pickColor(input.accent, DEFAULT_THEME.accent),
    background: pickColor(input.background, DEFAULT_THEME.background),
    surface: pickColor(input.surface, DEFAULT_THEME.surface),
    font,
    design: input.design === 'gold-script' ? 'gold-script' : DEFAULT_THEME.design,
    number: input.number === 'white-right' ? 'white-right' : DEFAULT_THEME.number,
    line: typeof input.line === 'string' ? input.line.slice(0, LINE_MAX) : DEFAULT_THEME.line,
  };
}
