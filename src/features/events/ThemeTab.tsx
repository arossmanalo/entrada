import { useState } from 'react';
import { showToast } from '../../components/toast';
import { updateEvent } from '../../api/events';
import { errorMessage } from '../../api/errors';
import { assetUrl } from '../../api/storage';
import { EventThemeScope } from '../../components/EventThemeScope';
import { splitAtNumber } from '../../lib/eventNumber';
import { isHexColor } from '../../lib/theme/color';
import {
  LINE_MAX,
  THEME_PRESETS,
  type EventTheme,
  type StageDesign,
  type StageNumber,
  type ThemeLook,
} from '../../lib/theme/eventTheme';
import { EVENT_FONTS } from '../../lib/theme/fonts';
import { ChoiceCards } from '../../components/ChoiceCards';
import { Select } from '../../components/Select';
import { StageSet } from '../stage/StageSet';
import { TitleCard } from '../wall/TitleCard';
import { useEventContext } from './eventContext';
import './ThemeTab.css';

/** Event screens sit on fixed black, so only these two colours are the event's own. */
type ColorKey = 'primary' | 'accent';

const COLOR_FIELDS: { key: ColorKey; label: string; hint: string }[] = [
  {
    key: 'primary',
    label: 'Main colour',
    hint: 'The metal on the main screen, and the buttons on guests’ phones. Dark colours are lightened wherever they have to be read.',
  },
  { key: 'accent', label: 'Accent', hint: 'Confetti, and the trim on the raffle draws.' },
];

const DESIGNS: { value: StageDesign; label: string; hint: string }[] = [
  { value: 'sunburst', label: 'Sunburst', hint: 'A retro sun and its rays on a dark, polished stage.' },
  { value: 'gold-script', label: 'Gold script', hint: 'Solid lettering, gold handwriting and gold dust on charcoal.' },
];

const NUMBERS: { value: StageNumber; label: string; hint: string }[] = [
  { value: 'gold-left', label: 'Gold, on the left', hint: 'Stands apart from the name, with its word in a paler gold.' },
  { value: 'white-right', label: 'White, on the right', hint: 'Reads on from the name, so it keeps its “st”, “nd”, “rd” or “th”.' },
];

const LOOK_KEYS = ['primary', 'accent', 'background', 'surface', 'font'] as const;

function sameLook(a: ThemeLook, b: ThemeLook): boolean {
  return LOOK_KEYS.every((key) => a[key].toLowerCase() === b[key].toLowerCase());
}

function sameTheme(a: EventTheme, b: EventTheme): boolean {
  return sameLook(a, b) && a.design === b.design && a.number === b.number && a.line === b.line;
}

export function ThemeTab() {
  const { event, replaceEvent } = useEventContext();
  const [draft, setDraft] = useState<EventTheme>(event.theme);
  const [hexText, setHexText] = useState<Record<ColorKey, string>>({
    primary: event.theme.primary,
    accent: event.theme.accent,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = !sameTheme(draft, event.theme);
  const logo = assetUrl(event.logoPath);
  const numbered = splitAtNumber(event.name);

  function setColor(key: ColorKey, value: string) {
    setHexText((current) => ({ ...current, [key]: value }));
    if (isHexColor(value)) {
      const normalized = value.startsWith('#') ? value : `#${value}`;
      setDraft((current) => ({ ...current, [key]: normalized.toLowerCase() }));
    }
  }

  /** A preset only brings a look, so the main screen keeps its design. */
  function applyTheme(theme: ThemeLook) {
    setDraft((current) => ({ ...current, ...theme }));
    setHexText({ primary: theme.primary, accent: theme.accent });
  }

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await updateEvent(event.id, { theme: { ...draft, line: draft.line.trim() } });
      replaceEvent(saved);
      setDraft(saved.theme);
      showToast('Theme saved');
    } catch (saveError: unknown) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="theme-tab">
      <div className="theme-tab__controls">
        <section className="theme-tab__group">
          <ChoiceCards
            legend="Main screen design"
            name="stage-design"
            choices={DESIGNS}
            value={draft.design}
            onChange={(design) => setDraft((current) => ({ ...current, design }))}
          />
          {draft.design === 'gold-script' && numbered ? (
            <ChoiceCards
              legend="The number in the event’s name"
              name="stage-number"
              choices={NUMBERS}
              value={draft.number}
              onChange={(number) => setDraft((current) => ({ ...current, number }))}
            />
          ) : null}
          {draft.design === 'gold-script' ? (
            <label className="field">
              <span className="field__label">Line under the number</span>
              <input
                className="input"
                value={draft.line}
                maxLength={LINE_MAX}
                onChange={(changeEvent) => setDraft((current) => ({ ...current, line: changeEvent.target.value }))}
              />
              <span className="field__hint">Shown while guests arrive. Leave it empty for none.</span>
            </label>
          ) : null}
        </section>

        <section className="theme-tab__group">
          <h2>Start from a preset</h2>
          <div className="preset-list">
            {THEME_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                className="preset"
                aria-pressed={sameLook(preset.theme, draft)}
                onClick={() => applyTheme(preset.theme)}
              >
                <span className="preset__swatches" aria-hidden="true">
                  <span style={{ background: preset.theme.primary }} />
                  <span style={{ background: preset.theme.accent }} />
                </span>
                {preset.name}
              </button>
            ))}
          </div>
        </section>

        <section className="theme-tab__group">
          <h2>Colours</h2>
          {COLOR_FIELDS.map((field) => (
            <div key={field.key} className="color-field">
              <input
                type="color"
                aria-label={`${field.label} picker`}
                value={draft[field.key]}
                onChange={(changeEvent) => setColor(field.key, changeEvent.target.value)}
              />
              <label className="field">
                <span className="field__label">{field.label}</span>
                <input
                  className="input color-field__hex"
                  value={hexText[field.key]}
                  spellCheck={false}
                  maxLength={7}
                  aria-invalid={!isHexColor(hexText[field.key])}
                  onChange={(changeEvent) => setColor(field.key, changeEvent.target.value.trim())}
                />
                <span className="field__hint">{field.hint}</span>
              </label>
            </div>
          ))}
        </section>

        <section className="theme-tab__group">
          <label className="field">
            <span className="field__label">Font</span>
            <Select
              value={draft.font}
              onChange={(font) => setDraft((current) => ({ ...current, font }))}
              options={EVENT_FONTS.map((font) => ({ value: font.family, label: font.family }))}
            />
            <span className="field__hint">
              For the event’s name on guests’ phones and the entrance sign. The main screen has its own lettering.
            </span>
          </label>
        </section>

        {error ? (
          <div className="notice notice--error" role="alert">
            {error}
          </div>
        ) : null}

        <div className="theme-tab__save">
          <button className="btn btn--primary" type="button" disabled={!dirty || saving} onClick={() => void handleSave()}>
            {saving ? 'Saving…' : 'Save theme'}
          </button>
          {dirty ? (
            <button className="btn btn--quiet" type="button" onClick={() => applyTheme(event.theme)}>
              Discard changes
            </button>
          ) : (
            <span className="muted">All changes saved.</span>
          )}
        </div>
      </div>

      <div className="theme-tab__preview" aria-label="Preview">
        <EventThemeScope theme={draft} className="theme-preview event-stage">
          <StageSet
            theme={draft}
            view={numbered ? 'title' : 'show'}
            digits={numbered?.number}
            ending={numbered?.ending}
            className="theme-preview__screen"
          >
            <TitleCard
              event={{ ...event, checkedInCount: 128 }}
              logo={logo}
              hasNumber={numbered !== null}
              line={draft.line}
              qrUrl={null}
            />
          </StageSet>
          <div className="theme-preview__form">
            <span className="ev-label">
              Your full name
              <span className="ev-input theme-preview__input">Maria Santos</span>
            </span>
            <span className="ev-btn">I’m here</span>
          </div>
        </EventThemeScope>
      </div>
    </div>
  );
}
