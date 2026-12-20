import { useState } from 'react';
import { showToast } from '../../components/toast';
import { updateEvent } from '../../api/events';
import { errorMessage } from '../../api/errors';
import { assetUrl } from '../../api/storage';
import { EventThemeScope } from '../../components/EventThemeScope';
import { isHexColor } from '../../lib/theme/color';
import { THEME_PRESETS, type EventTheme } from '../../lib/theme/eventTheme';
import { EVENT_FONTS } from '../../lib/theme/fonts';
import { Select } from '../../components/Select';
import { useEventContext } from './eventContext';
import './ThemeTab.css';

/** Event screens sit on a fixed black stage, so only these two colours are the event's own. */
type ColorKey = 'primary' | 'accent';

const COLOR_FIELDS: { key: ColorKey; label: string; hint: string }[] = [
  {
    key: 'primary',
    label: 'Main colour',
    hint: 'The one colour on the black screens: buttons, the newest arrival, the winner. Dark colours are lightened so they stay readable.',
  },
  { key: 'accent', label: 'Accent', hint: 'Confetti and highlights.' },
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
                className={`preset${sameTheme(preset.theme, draft) ? ' preset--on' : ''}`}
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
          <div className="theme-preview__screen">
            <div className="theme-preview__poster">
              <p className="theme-preview__title">
                {logo ? <img src={logo} alt="" className="theme-preview__logo" /> : null}
                {event.name}
              </p>
              <p className="theme-preview__count">
                <span className="theme-preview__number">128</span>
                <span className="theme-preview__caption">guests have arrived</span>
              </p>
            </div>
            <ol className="theme-preview__names" aria-label="Sample arrivals">
              <li className="theme-preview__newest">Maria</li>
              <li>Juan</li>
              <li>Bea</li>
            </ol>
          </div>
          <div className="theme-preview__row">
            <div className="theme-preview__form">
              <span className="ev-label">
                Your full name
                <span className="ev-input theme-preview__input">Maria Santos</span>
              </span>
              <span className="ev-btn">I’m here</span>
            </div>
            <div className="theme-preview__winner">
              <span className="theme-preview__prize">Grand prize</span>
              <span className="theme-preview__winner-name">Juan Dela Cruz</span>
            </div>
          </div>
        </EventThemeScope>
      </div>
    </div>
  );
}
