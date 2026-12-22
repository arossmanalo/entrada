import { useState } from 'react';
import { showToast } from '../../components/toast';
import { updateEvent } from '../../api/events';
import { errorMessage } from '../../api/errors';
import { assetUrl } from '../../api/storage';
import { EventThemeScope } from '../../components/EventThemeScope';
import { eventNumber } from '../../lib/eventNumber';
import { isHexColor } from '../../lib/theme/color';
import { THEME_PRESETS, type EventTheme } from '../../lib/theme/eventTheme';
import { EVENT_FONTS } from '../../lib/theme/fonts';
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
    hint: 'The metal of the sunburst on the main screen, and the buttons on guests’ phones. Dark colours are lightened wherever they have to be read.',
  },
  { key: 'accent', label: 'Accent', hint: 'Confetti, and the trim on the raffle draws.' },
];

function sameTheme(a: EventTheme, b: EventTheme): boolean {
  return (Object.keys(a) as (keyof EventTheme)[]).every((key) => a[key].toLowerCase() === b[key].toLowerCase());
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
  const number = eventNumber(event.name);

  function setColor(key: ColorKey, value: string) {
    setHexText((current) => ({ ...current, [key]: value }));
    if (isHexColor(value)) {
      const normalized = value.startsWith('#') ? value : `#${value}`;
      setDraft((current) => ({ ...current, [key]: normalized.toLowerCase() }));
    }
  }

  function applyTheme(theme: EventTheme) {
    setDraft(theme);
    setHexText({ primary: theme.primary, accent: theme.accent });
  }

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      replaceEvent(await updateEvent(event.id, { theme: draft }));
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
          <h2>Start from a preset</h2>
          <div className="preset-list">
            {THEME_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                className="preset"
                aria-pressed={sameTheme(preset.theme, draft)}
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
            view={number ? 'title' : 'show'}
            digits={number}
            className="theme-preview__screen"
          >
            <TitleCard
              event={{ ...event, checkedInCount: 128 }}
              logo={logo}
              hasNumber={number !== null}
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
