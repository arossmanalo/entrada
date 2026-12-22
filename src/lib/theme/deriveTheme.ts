import { contrastRatio, mix } from './color';
import type { EventTheme, ThemeLook } from './eventTheme';
import { fontStack } from './fonts';
import { champagne, metalFor, metalShade } from './metal';

export const TEXT_CONTRAST = 4.5;
export const LARGE_CONTRAST = 3;

const INK_DARK = '#000000';
const INK_LIGHT = '#ffffff';

export interface ContrastWarning {
  field: keyof ThemeLook;
  message: string;
  ratio: number;
}

export interface DerivedTheme {
  vars: Record<string, string>;
  warnings: ContrastWarning[];
}

/**
 * Text colour for a background: near-black or the reference's porcelain white. With a tint,
 * it leans slightly toward that colour, backing off if it would drop below 4.5:1.
 */
export function readableTextOn(background: string, tint?: string): string {
  const useDark = contrastRatio(INK_DARK, background) >= contrastRatio(INK_LIGHT, background);
  const base = useDark ? '#111111' : '#f5f5f7';
  if (tint === undefined) {
    if (contrastRatio(base, background) >= TEXT_CONTRAST) return base;
    return useDark ? INK_DARK : INK_LIGHT;
  }
  for (const amount of [0.14, 0.08, 0.04, 0]) {
    const candidate = mix(base, tint, amount);
    if (contrastRatio(candidate, background) >= TEXT_CONTRAST) return candidate;
  }
  return useDark ? INK_DARK : INK_LIGHT;
}

/** Softer text for secondary copy that still passes 4.5:1. */
function mutedTextOn(background: string, text: string): string {
  for (const amount of [0.4, 0.3, 0.2, 0.1]) {
    const candidate = mix(text, background, amount);
    if (contrastRatio(candidate, background) >= TEXT_CONTRAST) return candidate;
  }
  return text;
}

/** The event screens' fixed surfaces: a black stage with charcoal panels on it. */
export const STAGE_BACKGROUND = '#000000';
export const STAGE_SURFACE = '#1d1d1f';

/** The Gold script design's charcoal wall, and the same room on guests' phones, a step darker. */
export const WALL_BACKGROUND = '#3d3b39';
const WALL_PHONE_BACKGROUND = '#2b2a28';

/** Lighten a colour toward white until it reads as text, on the black stage unless told otherwise. */
export function liftForStage(colour: string, contrast = TEXT_CONTRAST, background = STAGE_BACKGROUND): string {
  for (const amount of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]) {
    const candidate = mix(colour, '#ffffff', amount);
    if (contrastRatio(candidate, background) >= contrast) return candidate;
  }
  return '#ffffff';
}

/**
 * The theme as the event screens use it: the stage's own surfaces, with the event's main
 * colour as the one accent, lifted where it would sink into the black.
 */
export function onStage(theme: EventTheme): EventTheme {
  if (theme.design === 'gold-script') {
    return {
      ...theme,
      background: WALL_PHONE_BACKGROUND,
      surface: WALL_BACKGROUND,
      primary: scriptGold(theme.primary, WALL_BACKGROUND),
    };
  }
  return {
    ...theme,
    background: STAGE_BACKGROUND,
    surface: STAGE_SURFACE,
    primary: liftForStage(theme.primary),
  };
}

/** The main screen is read from the back of a hall, so its colour stands out a little more. */
export const SET_CONTRAST = 5;

/** The event's metal as the pale, polished gold of the handwriting, readable on this wall. */
function scriptGold(colour: string, wall: string): string {
  return liftForStage(metalShade(champagne(metalFor(colour)), 0.85, 0.7), SET_CONTRAST, wall);
}

/**
 * The theme as the main screen's set uses it: the event's main colour as the metal of the
 * sunburst, with the dim room it throws its light into behind the words, or as the handwriting
 * on the charcoal wall.
 */
export function onSet(theme: EventTheme): EventTheme {
  if (theme.design === 'gold-script') {
    const primary = scriptGold(theme.primary, WALL_BACKGROUND);
    return { ...theme, background: WALL_BACKGROUND, surface: '#4a4744', primary };
  }
  const metal = metalFor(theme.primary);
  const background = metalShade(metal, 1.6, 0.024);
  return {
    ...theme,
    background,
    surface: metalShade(metal, 1.6, 0.05),
    primary: liftForStage(metalShade(metal, 1.3), SET_CONTRAST, background),
  };
}

/**
 * Accent is only ever used as a fill with `--ev-on-accent` text on it, never as text on
 * the background, so it has no contrast warning of its own.
 */
export function deriveTheme(theme: ThemeLook): DerivedTheme {
  // Type on the stage and its panels stays neutral; only text on the event's colours leans.
  const text = readableTextOn(theme.background);
  const onSurface = readableTextOn(theme.surface);
  const onPrimary = readableTextOn(theme.primary, theme.primary);
  const onAccent = readableTextOn(theme.accent, theme.accent);

  const warnings: ContrastWarning[] = [];
  const primaryRatio = contrastRatio(theme.primary, theme.background);
  if (primaryRatio < LARGE_CONTRAST) {
    warnings.push({
      field: 'primary',
      ratio: primaryRatio,
      message: 'The main colour is hard to see on the background. Buttons and headings may disappear on a projector.',
    });
  }
  const surfaceRatio = contrastRatio(theme.surface, theme.background);
  if (surfaceRatio < 1.04) {
    warnings.push({
      field: 'surface',
      ratio: surfaceRatio,
      message: 'Panels blend into the background. Pick a surface colour a little lighter or darker.',
    });
  }

  const vars: Record<string, string> = {
    '--ev-bg': theme.background,
    '--ev-surface': theme.surface,
    '--ev-primary': theme.primary,
    '--ev-primary-hover': mix(theme.primary, text, 0.15),
    '--ev-accent': theme.accent,
    '--ev-text': text,
    '--ev-text-muted': mutedTextOn(theme.background, text),
    '--ev-on-surface': onSurface,
    '--ev-on-surface-muted': mutedTextOn(theme.surface, onSurface),
    '--ev-on-primary': onPrimary,
    '--ev-on-accent': onAccent,
    '--ev-border': mix(theme.background, text, 0.16),
    '--ev-border-strong': mix(theme.background, text, 0.32),
    '--ev-display': fontStack(theme.font),
  };
  return { vars, warnings };
}
