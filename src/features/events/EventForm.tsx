import { useMemo, useState, type FormEvent } from 'react';
import type { EventInput } from '../../api/events';
import { errorMessage } from '../../api/errors';
import { EVENT_STATUSES, type EventStatus } from '../../api/types';
import { isValidSlug, slugify } from '../../lib/slug';
import { isValidTimeZone, utcIsoToZonedLocal, zonedLocalToUtcIso } from '../../lib/time';
import { DateTimeField } from '../../components/DateTimeField';
import { Select } from '../../components/Select';
import { SlideMark } from '../../components/SlideMark';
import './EventForm.css';

export type EventDetails = Pick<
  EventInput,
  'name' | 'slug' | 'startsAt' | 'venue' | 'timezone' | 'status' | 'selfCheckinEnabled' | 'excludePreviousWinners'
>;

const STATUS_HELP: Record<EventStatus, string> = {
  draft: 'Hidden. Check-in and the main screen don’t work yet.',
  open: 'Guests can check in. The main screen is live.',
  closed: 'Check-in is off. The main screen and raffle still work.',
};

const STATUS_NAMES: Record<EventStatus, string> = { draft: 'Draft', open: 'Open', closed: 'Closed' };

function timeZones(current: string): string[] {
  const zones = Intl.supportedValuesOf('timeZone');
  return zones.includes(current) ? zones : [current, ...zones];
}

interface Props {
  initial: EventDetails;
  /** New events derive the link name from the title until it is edited by hand. */
  isNew: boolean;
  submitLabel: string;
  onSubmit: (details: EventDetails) => Promise<void>;
}

export function EventForm({ initial, isNew, submitLabel, onSubmit }: Props) {
  const [name, setName] = useState(initial.name);
  const [slug, setSlug] = useState(initial.slug);
  const [slugEdited, setSlugEdited] = useState(!isNew);
  const [timezone, setTimezone] = useState(initial.timezone);
  const [startsLocal, setStartsLocal] = useState(utcIsoToZonedLocal(initial.startsAt, initial.timezone));
  const [venue, setVenue] = useState(initial.venue ?? '');
  const [status, setStatus] = useState<EventStatus>(initial.status);
  const [selfCheckin, setSelfCheckin] = useState(initial.selfCheckinEnabled);
  const [excludeWinners, setExcludeWinners] = useState(initial.excludePreviousWinners);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const zones = useMemo(() => timeZones(timezone), [timezone]);

  function handleName(value: string) {
    setName(value);
    if (!slugEdited) setSlug(slugify(value));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setSaved(false);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Give the event a name.');
      return;
    }
    if (!isValidSlug(slug)) {
      setError('The link name can use lowercase letters, numbers and dashes, and can’t start or end with a dash.');
      return;
    }
    if (!isValidTimeZone(timezone)) {
      setError('Pick a time zone from the list.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        name: trimmedName,
        slug,
        startsAt: startsLocal ? zonedLocalToUtcIso(startsLocal, timezone) : null,
        venue: venue.trim() || null,
        timezone,
        status,
        selfCheckinEnabled: selfCheckin,
        excludePreviousWinners: excludeWinners,
      });
      setSaved(true);
    } catch (submitError: unknown) {
      setError(errorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="event-form" onSubmit={(event) => void handleSubmit(event)}>
      <label className="field event-form__wide">
        <span className="field__label">Event name</span>
        <input
          className="input"
          value={name}
          maxLength={120}
          required
          onChange={(event) => handleName(event.target.value)}
        />
      </label>

      <label className="field event-form__wide">
        <span className="field__label">Link name</span>
        <input
          className="input"
          value={slug}
          maxLength={60}
          required
          spellCheck={false}
          onChange={(event) => {
            setSlugEdited(true);
            setSlug(event.target.value.toLowerCase());
          }}
        />
        <span className="field__hint">
          The event’s web address: <strong>{window.location.origin}/e/{slug || '…'}</strong>. Guests check in
          by scanning the QR on the entrance sign, not by typing this.
        </span>
      </label>

      <DateTimeField label="Starts" value={startsLocal} onChange={setStartsLocal} />

      <label className="field">
        <span className="field__label">Time zone</span>
        <Select
          value={timezone}
          onChange={setTimezone}
          options={zones.map((zone) => ({ value: zone, label: zone.replace(/_/g, ' ') }))}
        />
      </label>

      <label className="field event-form__wide">
        <span className="field__label">Venue</span>
        <input className="input" value={venue} maxLength={160} onChange={(event) => setVenue(event.target.value)} />
      </label>

      <fieldset className="event-form__status event-form__wide">
        <legend className="field__label">Status</legend>
        <div className="event-form__status-options">
          <SlideMark className="status-option__mark" selector=".status-option--on" activeKey={status} />
          {EVENT_STATUSES.map((value) => (
            <label key={value} className={`status-option${status === value ? ' status-option--on' : ''}`}>
              <input
                type="radio"
                name="status"
                value={value}
                checked={status === value}
                onChange={() => setStatus(value)}
              />
              <span className="status-option__name">{STATUS_NAMES[value]}</span>
              <span className="status-option__help">{STATUS_HELP[value]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="event-form__wide event-form__checks">
        <label className="check">
          <input type="checkbox" checked={selfCheckin} onChange={(event) => setSelfCheckin(event.target.checked)} />
          <span>
            Let guests check themselves in by scanning the event QR code
            <span className="field__hint"> Turn off if only you, the host, should check people in.</span>
          </span>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={excludeWinners}
            onChange={(event) => setExcludeWinners(event.target.checked)}
          />
          <span>
            One prize per person
            <span className="field__hint"> Anyone who already won is left out of later draws.</span>
          </span>
        </label>
      </div>

      {error ? (
        <div className="notice notice--error event-form__wide" role="alert">
          {error}
        </div>
      ) : null}
      {saved && !isNew ? (
        <div className="notice notice--ok event-form__wide" role="status">
          Saved.
        </div>
      ) : null}

      <div className="event-form__wide">
        <button className="btn btn--primary" type="submit" disabled={submitting}>
          {submitting ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
