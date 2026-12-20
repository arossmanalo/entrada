export interface EventFont {
  family: string;
  /** CSS fallback stack after the family. */
  fallback: string;
}

/** Fonts an organiser can choose for an event's screens (all on Google Fonts). */
export const EVENT_FONTS: readonly EventFont[] = [
  { family: 'Schibsted Grotesk', fallback: 'sans-serif' },
  { family: 'Bricolage Grotesque', fallback: 'sans-serif' },
  { family: 'Archivo', fallback: 'sans-serif' },
  { family: 'Lexend', fallback: 'sans-serif' },
  { family: 'Fraunces', fallback: 'serif' },
  { family: 'DM Serif Display', fallback: 'serif' },
  { family: 'Playfair Display', fallback: 'serif' },
  { family: 'Bodoni Moda', fallback: 'serif' },
  { family: 'Bebas Neue', fallback: 'sans-serif' },
  { family: 'Rubik', fallback: 'sans-serif' },
  { family: 'Courier Prime', fallback: 'monospace' },
];

export const DEFAULT_FONT = 'Schibsted Grotesk';

export function findFont(family: string): EventFont | undefined {
  return EVENT_FONTS.find((font) => font.family === family);
}

export function fontStack(family: string): string {
  const font = findFont(family) ?? findFont(DEFAULT_FONT);
  return font ? `'${font.family}', ${font.fallback}` : 'sans-serif';
}

export function googleFontUrl(family: string): string {
  const name = encodeURIComponent(family).replace(/%20/g, '+');
  return `https://fonts.googleapis.com/css2?family=${name}:wght@400;600;700&display=swap`;
}
