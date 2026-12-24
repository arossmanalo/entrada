import { useState, type FormEvent } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router';
import { errorMessage } from '../../api/errors';
import { selfCheckIn, type SelfCheckInResult } from '../../api/public';
import { cleanName } from '../../lib/names/normalize';
import { useSession } from '../auth/session';
import { ArrivedMark } from './ArrivedMark';
import { deviceId } from './deviceId';
import { PublicMessage, PublicShell } from './PublicShell';
import { rememberedTicket, rememberTicket } from './rememberedTicket';
import { usePublicEvent } from './usePublicEvent';

/**
 * Guests reach this page by scanning the venue QR, whose link carries the event's check-in
 * code, and check themselves in once from their own phone. The signed-in host can type in
 * any guest who has no phone, one after another.
 */
export function CheckInPage() {
  const { slug = '' } = useParams();
  const [searchParams] = useSearchParams();
  const code = searchParams.get('k');
  const event = usePublicEvent(slug);
  const session = useSession();
  const [savedTicket, setSavedTicket] = useState(() => rememberedTicket(slug));
  const [result, setResult] = useState<SelfCheckInResult | null>(null);

  if (event.data === null || session.status === 'loading') {
    if (event.status === 'loading' || session.status === 'loading') return <PublicMessage title="Loading…" />;
    if (event.error) {
      return (
        <PublicMessage title="Couldn’t load this event">
          <p>{event.error}</p>
          <button className="ev-btn" type="button" onClick={() => void event.reload()}>
            Try again
          </button>
        </PublicMessage>
      );
    }
    return (
      <PublicMessage title="Event not found">
        <p>This check-in link isn’t active. Check the link or ask the organiser.</p>
      </PublicMessage>
    );
  }

  const current = event.data;
  const isHost = session.status === 'signed-in' && session.isAdmin;

  if (isHost) {
    return (
      <PublicShell event={current}>
        {current.status === 'open' ? (
          <HostCheckIn slug={slug} />
        ) : (
          <section className="public__panel">
            <h2>Check-in isn’t open</h2>
            <p>Set the event to Open in its details to check guests in.</p>
          </section>
        )}
      </PublicShell>
    );
  }

  if (result) {
    return (
      <PublicShell event={current}>
        <section className={`public__panel${result.ticketToken ? ' public__panel--arrived' : ''}`} aria-live="polite">
          {result.ticketToken ? (
            <>
              <ArrivedMark />
              <h2>Welcome, {result.firstName}!</h2>
              <p>You’re checked in and entered in the raffle. Keep an eye on the big screen.</p>
              <Link className="ev-btn" to={`/e/${slug}/me`}>
                Polls and activities
              </Link>
            </>
          ) : (
            <>
              <h2>{result.firstName} is already checked in</h2>
              <p>If that wasn’t you, please see the host at the entrance.</p>
            </>
          )}
        </section>
      </PublicShell>
    );
  }

  // This phone has already checked its guest in: no second name from the same phone.
  if (savedTicket) return <Navigate to={`/e/${slug}/me`} replace />;

  if (current.status === 'closed' || !current.selfCheckinEnabled) {
    return (
      <PublicShell event={current}>
        <section className="public__panel">
          <h2>{current.status === 'closed' ? 'Check-in has closed' : 'Check in at the entrance'}</h2>
          <p>
            {current.status === 'closed'
              ? 'Check-in for this event is over. If you’re here, please see the host.'
              : 'Tell the host your name at the entrance and they’ll check you in.'}
          </p>
        </section>
      </PublicShell>
    );
  }

  if (current.checkinLocked && !code) {
    return (
      <PublicShell event={current}>
        <section className="public__panel">
          <h2>Scan the QR code at the venue</h2>
          <p>Check-in opens when you scan the event’s QR code with your phone camera at the entrance.</p>
        </section>
      </PublicShell>
    );
  }

  return (
    <PublicShell event={current}>
      <NameForm
        title="Check in"
        nameLabel="Your full name"
        emailLabel="Email you registered with"
        submitLabel="I’m here"
        note="One guest per phone. Anyone without a phone can check in with the host at the entrance."
        onSubmit={async (name, email) => {
          const checkIn = await selfCheckIn(slug, name, email, code, deviceId());
          if (checkIn.ticketToken) {
            rememberTicket(slug, checkIn.ticketToken);
            setSavedTicket(checkIn.ticketToken);
          }
          setResult(checkIn);
        }}
      />
    </PublicShell>
  );
}

/** The host's own device: nothing is remembered here, so the next guest can follow. */
function HostCheckIn({ slug }: { slug: string }) {
  const [result, setResult] = useState<{ name: string; checkIn: SelfCheckInResult } | null>(null);

  if (result) {
    const { name, checkIn } = result;
    return (
      <section
        className={`public__panel${checkIn.alreadyCheckedIn ? '' : ' public__panel--arrived'}`}
        aria-live="polite"
      >
        {checkIn.alreadyCheckedIn ? null : <ArrivedMark />}
        <h2>{checkIn.alreadyCheckedIn ? `${name} was already checked in` : `${name} is checked in`}</h2>
        <p>
          {checkIn.alreadyCheckedIn
            ? 'Nothing changed. If this is someone else with the same name, add a middle name or initial.'
            : 'They’re on the attendance list and in the raffle.'}
        </p>
        <button className="ev-btn" type="button" onClick={() => setResult(null)}>
          Check in another guest
        </button>
      </section>
    );
  }

  return (
    <NameForm
      title="Check in a guest"
      nameLabel="Guest’s full name"
      emailLabel="Email they registered with"
      submitLabel="Check in"
      note="You’re signed in as the host, so you can check in guests who don’t have a phone."
      onSubmit={async (name, email) => setResult({ name, checkIn: await selfCheckIn(slug, name, email, null, null) })}
    />
  );
}

function NameForm({
  title,
  nameLabel,
  emailLabel,
  submitLabel,
  note,
  onSubmit,
}: {
  title: string;
  nameLabel: string;
  emailLabel: string;
  submitLabel: string;
  note?: string;
  onSubmit: (name: string, email: string | null) => Promise<void>;
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [showEmail, setShowEmail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(formEvent: FormEvent) {
    formEvent.preventDefault();
    if (submitting) return;
    const name = cleanName(fullName);
    if (name.length < 2) {
      setError('Enter the full name.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(name, email.trim() || null);
    } catch (submitError: unknown) {
      setError(errorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="public__panel" onSubmit={(formEvent) => void handleSubmit(formEvent)}>
      <h2>{title}</h2>
      {note ? <p className="ev-muted">{note}</p> : null}
      <label className="ev-label">
        {nameLabel}
        <input
          className="ev-input"
          autoComplete="name"
          maxLength={120}
          required
          value={fullName}
          onChange={(changeEvent) => setFullName(changeEvent.target.value)}
        />
      </label>
      {showEmail ? (
        <label className="ev-label">
          {emailLabel}
          <input
            className="ev-input"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(changeEvent) => setEmail(changeEvent.target.value)}
          />
        </label>
      ) : (
        <button className="public__link-button" type="button" onClick={() => setShowEmail(true)}>
          Registered with an email? Add it so we find the right name faster.
        </button>
      )}
      {error ? (
        <p className="ev-alert" role="alert">
          {error}
        </p>
      ) : null}
      <button className="ev-btn" type="submit" disabled={submitting}>
        {submitting ? 'Checking in…' : submitLabel}
      </button>
    </form>
  );
}
