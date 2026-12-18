import { contrastRatio, mix } from './color';
import type { EventTheme } from './eventTheme';
import { fontStack } from './fonts';

export const TEXT_CONTRAST = 4.5;
export const LARGE_CONTRAST = 3;

const INK_DARK = '#000000';
const INK_LIGHT = '#ffffff';

export interface ContrastWarning {
  field: keyof EventTheme;
  message: string;
  ratio: number;
}

export interface DerivedTheme {
  vars: Record<string, string>;
  warnings: ContrastWarning[];
}

/**
 * Text colour for a background: near-black or near-white, tinted slightly toward
 * the brand colour, backing off the tint if it would drop below 4.5:1.
 */
export function readableTextOn(background: string, tint: string): string {
  const useDark = contrastRatio(INK_DARK, background) >= contrastRatio(INK_LIGHT, background);
  const base = useDark ? '#111111' : '#fafafa';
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

/**
 * Accent is only ever used as a fill with `--ev-on-accent` text on it, never as text on
 * the background, so it has no contrast warning of its own.
 */
export function deriveTheme(theme: EventTheme): DerivedTheme {
  const text = readableTextOn(theme.background, theme.primary);
  const onSurface = readableTextOn(theme.surface, theme.primary);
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
    '--ev-font': fontStack(theme.font),
  };
  return { vars, warnings };
}
