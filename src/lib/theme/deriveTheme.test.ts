import { describe, expect, it } from 'vitest';
import { contrastRatio, mix, parseHex } from './color';
import {
  deriveTheme,
  liftForStage,
  onSet,
  onStage,
  readableTextOn,
  SET_CONTRAST,
  STAGE_BACKGROUND,
  TEXT_CONTRAST,
} from './deriveTheme';
import { DEFAULT_THEME, LINE_MAX, parseEventTheme, THEME_PRESETS, type EventTheme } from './eventTheme';

/** Every preset in both designs. */
const THEMES = THEME_PRESETS.flatMap(({ name, theme }) =>
  (['sunburst', 'gold-script'] as const).map((design): { name: string; theme: EventTheme } => ({
    name: `${name}, ${design}`,
    theme: { ...DEFAULT_THEME, ...theme, design },
  })),
);

describe('color', () => {
  it('parses short and long hex', () => {
    expect(parseHex('#fff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(parseHex('1f5c4a')).toEqual({ r: 31, g: 92, b: 74 });
    expect(parseHex('#12345')).toBeNull();
    expect(parseHex('red')).toBeNull();
  });

  it('computes WCAG contrast', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5);
  });

  it('mixes colours', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mix('#102030', '#102030', 0.3)).toBe('#102030');
  });
});

describe('readableTextOn', () => {
  const backgrounds = ['#ffffff', '#000000', '#777777', '#ffeb3b', '#1d4e89', '#d1342f', '#14161c', '#7f7f7f'];
  it.each(backgrounds)('passes 4.5:1 on %s', (bg) => {
    expect(contrastRatio(readableTextOn(bg, '#d1342f'), bg)).toBeGreaterThanOrEqual(TEXT_CONTRAST);
  });
});

describe('deriveTheme', () => {
  it('every text token passes 4.5:1 for every preset', () => {
    for (const preset of THEME_PRESETS) {
      const { vars } = deriveTheme(preset.theme);
      const pairs: [string, string][] = [
        ['--ev-text', '--ev-bg'],
        ['--ev-text-muted', '--ev-bg'],
        ['--ev-on-surface', '--ev-surface'],
        ['--ev-on-surface-muted', '--ev-surface'],
        ['--ev-on-primary', '--ev-primary'],
        ['--ev-on-accent', '--ev-accent'],
      ];
      for (const [fg, bg] of pairs) {
        expect(contrastRatio(vars[fg]!, vars[bg]!), `${preset.name} ${fg} on ${bg}`).toBeGreaterThanOrEqual(
          TEXT_CONTRAST,
        );
      }
    }
  });

  it('presets raise no warnings', () => {
    for (const preset of THEME_PRESETS) {
      expect(deriveTheme(preset.theme).warnings, preset.name).toEqual([]);
    }
  });

  it('warns when the primary colour vanishes into the background', () => {
    const { warnings } = deriveTheme({ ...DEFAULT_THEME, primary: '#f0ede6' });
    expect(warnings.map((w) => w.field)).toContain('primary');
  });

  it('warns when surface equals background', () => {
    const { warnings } = deriveTheme({ ...DEFAULT_THEME, surface: DEFAULT_THEME.background });
    expect(warnings.map((w) => w.field)).toContain('surface');
  });
});

describe('parseEventTheme', () => {
  it('falls back field by field', () => {
    const theme = parseEventTheme({ primary: '#123456', accent: 'nope', font: 'Comic Sans' });
    expect(theme.primary).toBe('#123456');
    expect(theme.accent).toBe(DEFAULT_THEME.accent);
    expect(theme.font).toBe(DEFAULT_THEME.font);
  });

  it('handles non-objects', () => {
    expect(parseEventTheme(null)).toEqual(DEFAULT_THEME);
    expect(parseEventTheme('x')).toEqual(DEFAULT_THEME);
  });
});

describe('the main screen’s design', () => {
  it('stays the sunburst for events saved before there was a choice, and for unknown designs', () => {
    expect(parseEventTheme({ primary: '#123456' }).design).toBe('sunburst');
    expect(parseEventTheme({ design: 'disco' }).design).toBe('sunburst');
    expect(parseEventTheme({ design: 'gold-script' }).design).toBe('gold-script');
  });

  it('has its number in gold unless the host picked white', () => {
    expect(parseEventTheme({ design: 'gold-script' }).number).toBe('gold-left');
    expect(parseEventTheme({ number: 'white-left' }).number).toBe('gold-left');
    expect(parseEventTheme({ number: 'white-right' }).number).toBe('white-right');
  });

  it('keeps an emptied line empty, and shortens one that would not fit', () => {
    expect(parseEventTheme({}).line).toBe(DEFAULT_THEME.line);
    expect(parseEventTheme({ line: '' }).line).toBe('');
    expect(parseEventTheme({ line: 'x'.repeat(200) }).line).toHaveLength(LINE_MAX);
  });
});

describe('onStage', () => {
  it('keeps a main colour that already reads on black', () => {
    expect(onStage({ ...DEFAULT_THEME, primary: '#d4a64a' }).primary).toBe('#d4a64a');
  });

  it('lifts a dark main colour until it reads on black', () => {
    for (const primary of ['#1d4e89', '#1f5c4a', '#000000', '#7a0019']) {
      const lifted = liftForStage(primary);
      expect(lifted, primary).not.toBe(primary);
      expect(contrastRatio(lifted, STAGE_BACKGROUND), primary).toBeGreaterThanOrEqual(TEXT_CONTRAST);
    }
  });

  it('puts every preset on its stage with readable text on its colour', () => {
    for (const preset of THEMES) {
      const { vars } = deriveTheme(onStage(preset.theme));
      if (preset.theme.design === 'sunburst') expect(vars['--ev-bg'], preset.name).toBe(STAGE_BACKGROUND);
      const onPrimary = vars['--ev-on-primary'] ?? '';
      const primary = vars['--ev-primary'] ?? '';
      expect(contrastRatio(onPrimary, primary), preset.name).toBeGreaterThanOrEqual(TEXT_CONTRAST);
    }
  });
});

describe('onSet', () => {
  it('keeps every preset readable on the main screen’s stage and panels', () => {
    for (const preset of THEMES) {
      const { vars } = deriveTheme(onSet(preset.theme));
      const ratio = (fg: string, bg: string) => contrastRatio(vars[fg] ?? '', vars[bg] ?? '');
      expect(ratio('--ev-text', '--ev-bg'), preset.name).toBeGreaterThanOrEqual(TEXT_CONTRAST);
      expect(ratio('--ev-text-muted', '--ev-bg'), preset.name).toBeGreaterThanOrEqual(TEXT_CONTRAST);
      expect(ratio('--ev-primary', '--ev-bg'), preset.name).toBeGreaterThanOrEqual(TEXT_CONTRAST);
      expect(ratio('--ev-on-surface', '--ev-surface'), preset.name).toBeGreaterThanOrEqual(TEXT_CONTRAST);
      expect(ratio('--ev-on-primary', '--ev-primary'), preset.name).toBeGreaterThanOrEqual(TEXT_CONTRAST);
    }
  });

  it('lifts a dark main colour until it reads on the stage', () => {
    for (const primary of ['#000080', '#4a0010', '#000000', DEFAULT_THEME.primary]) {
      const set = onSet({ ...DEFAULT_THEME, primary });
      expect(contrastRatio(set.primary, set.background), primary).toBeGreaterThanOrEqual(SET_CONTRAST);
    }
  });
});
