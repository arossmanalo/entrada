import { useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { updateEvent } from '../../api/events';
import { errorMessage } from '../../api/errors';
import { assetUrl } from '../../api/storage';
import { EventThemeScope } from '../../components/EventThemeScope';
import { isHexColor } from '../../lib/theme/color';
import { deriveTheme } from '../../lib/theme/deriveTheme';
import { THEME_PRESETS, type EventTheme } from '../../lib/theme/eventTheme';
import { EVENT_FONTS } from '../../lib/theme/fonts';
import { useEventContext } from './eventContext';
import './ThemeTab.css';

type ColorKey = 'primary' | 'accent' | 'background' | 'surface';

const COLOR_FIELDS: { key: ColorKey; label: string; hint: string }[] = [
  { key: 'primary', label: 'Main colour', hint: 'Buttons, headings, the raffle winner card.' },
  { key: 'accent', label: 'Accent', hint: 'Highlights and confetti. Used as a fill.' },
  { key: 'background', label: 'Background', hint: 'Behind everything on every screen.' },
  { key: 'surface', label: 'Panels', hint: 'Forms, tickets and name cards.' },
];

function sameTheme(a: EventTheme, b: EventTheme): boolean {
  return (Object.keys(a) as (keyof EventTheme)[]).every((key) => a[key].toLowerCase() === b[key].toLowerCase());
}

export function ThemeTab() {
  const { event, replaceEvent } = useEventContext();
  const [draft, setDraft] = useState<EventTheme>(event.theme);
  const [hexText, setHexText] = useState<Record<ColorKey, string>>({ ...event.theme });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const warnings = useMemo(() => deriveTheme(draft).warnings, [draft]);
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
    setHexText({ ...theme });
  }

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      replaceEvent(await updateEvent(event.id, { theme: draft }));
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
                  <span style={{ background: preset.theme.background }} />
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
            <select
              className="select"
              value={draft.font}
              onChange={(changeEvent) => setDraft((current) => ({ ...current, font: changeEvent.target.value }))}
            >
              {EVENT_FONTS.map((font) => (
                <option key={font.family} value={font.family}>
                  {font.family}
                </option>
              ))}
            </select>
          </label>
        </section>

        {warnings.length > 0 ? (
          <div className="notice notice--warn" role="status">
            {warnings.map((warning) => (
              <p key={warning.field}>
                <AlertTriangle size={14} aria-hidden="true" /> {warning.message} (contrast {warning.ratio.toFixed(1)}:1)
              </p>
            ))}
          </div>
        ) : null}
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
        <EventThemeScope theme={draft} className="theme-preview">
          <div className="theme-preview__head">
            {logo ? <img src={logo} alt="" className="theme-preview__logo" /> : null}
            <div>
              <p className="theme-preview__eyebrow ev-muted">Welcome to</p>
              <p className="theme-preview__title">{event.name}</p>
            </div>
          </div>
          <div className="theme-preview__form">
            <span className="ev-label">
              Your full name
              <span className="ev-input theme-preview__input">Maria Santos</span>
            </span>
            <span className="ev-btn">I’m here</span>
          </div>
          <div className="theme-preview__count">
            <span className="theme-preview__number">128</span>
            <span className="ev-muted">guests have arrived</span>
          </div>
          <div className="theme-preview__winner">
            <span className="theme-preview__prize">Grand prize</span>
            <span className="theme-preview__winner-name">Juan Dela Cruz</span>
          </div>
        </EventThemeScope>
      </div>
    </div>
  );
}
