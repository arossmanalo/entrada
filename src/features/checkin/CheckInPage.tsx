import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { errorMessage, isErrorCode } from '../../api/errors';
import { rememberedCheckIn, selfCheckIn, type SelfCheckInResult } from '../../api/public';
import { cleanName } from '../../lib/names/normalize';
import { ticketPath } from '../../lib/tickets';
import { PublicMessage, PublicShell } from './PublicShell';
import { forgetTicket, rememberedTicket, rememberTicket } from './rememberedTicket';
import { usePublicEvent } from './usePublicEvent';

export function CheckInPage() {
  const { slug = '' } = useParams();
  const event = usePublicEvent(slug);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [showEmail, setShowEmail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SelfCheckInResult | null>(null);
  const [savedTicket, setSavedTicket] = useState(() => rememberedTicket(slug));
  const [autoFinished, setAutoFinished] = useState(false);
  const autoStarted = useRef(false);

  const canSelfCheckIn = event.data?.status === 'open' && event.data.selfCheckinEnabled;
  const autoCheckingIn = canSelfCheckIn && savedTicket !== null && !autoFinished;

  // Scanning the venue QR on a phone that knows the guest checks them in with no typing.
  useEffect(() => {
    if (!autoCheckingIn || savedTicket === null || autoStarted.current) return;
    autoStarted.current = true;
    rememberedCheckIn(slug, savedTicket)
      .then((checkIn) => {
        setResult({ ...checkIn, registeredNow: false, ticketToken: savedTicket });
      })
      .catch((autoError: unknown) => {
        if (isErrorCode(autoError, 'ticket_unknown')) {
          forgetTicket(slug);
          setSavedTicket(null);
          setError('This phone’s saved ticket isn’t on the guest list any more. Check in with your name.');
        } else {
          setError(errorMessage(autoError));
        }
      })
      .finally(() => setAutoFinished(true));
  }, [autoCheckingIn, savedTicket, slug]);

  if (event.data === null) {
    if (event.status === 'loading') return <PublicMessage title="Loading…" />;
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

  async function handleSubmit(formEvent: FormEvent) {
    formEvent.preventDefault();
    if (submitting) return;
    const name = cleanName(fullName);
    if (name.length < 2) {
      setError('Enter your full name.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const checkIn = await selfCheckIn(slug, name, email.trim() || null);
      if (checkIn.ticketToken) rememberTicket(slug, checkIn.ticketToken);
      setResult(checkIn);
    } catch (submitError: unknown) {
      setError(errorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <PublicShell event={current}>
        <section className="public__panel" aria-live="polite">
          <h2>{result.alreadyCheckedIn ? `You’re already in, ${result.firstName}.` : `Welcome, ${result.firstName}!`}</h2>
          <p>
            {result.alreadyCheckedIn
              ? 'We had you checked in already. Enjoy the event.'
              : 'You’re checked in and entered in the raffle. Keep an eye on the big screen.'}
          </p>
          {result.ticketToken ? (
            <>
              <Link className="ev-btn" to={`/e/${slug}/me`}>
                Polls and activities
              </Link>
              <Link className="public__link-button" to={ticketPath(slug, result.ticketToken)}>
                Show my ticket
              </Link>
            </>
          ) : null}
          <button
            className="ev-btn"
            type="button"
            onClick={() => {
              setResult(null);
              setFullName('');
              setEmail('');
            }}
          >
            Check in someone else
          </button>
        </section>
      </PublicShell>
    );
  }

  if (autoCheckingIn) {
    return (
      <PublicShell event={current}>
        <section className="public__panel" aria-live="polite">
          <h2>Checking you in…</h2>
          <p>This phone has your ticket, so there’s nothing to type.</p>
        </section>
      </PublicShell>
    );
  }

  if (current.status === 'closed' || !current.selfCheckinEnabled) {
    return (
      <PublicShell event={current}>
        <section className="public__panel">
          <h2>{current.status === 'closed' ? 'Check-in has closed' : 'Check in at the registration desk'}</h2>
          <p>
            {current.status === 'closed'
              ? 'Check-in for this event is over. If you’re here, please see the registration desk.'
              : 'Show your ticket or tell the staff your name at the entrance.'}
          </p>
        </section>
      </PublicShell>
    );
  }

  return (
    <PublicShell event={current}>
      <form className="public__panel" onSubmit={(formEvent) => void handleSubmit(formEvent)}>
        <h2>Check in</h2>
        <label className="ev-label">
          Your full name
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
            Email you registered with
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
            Registered with an email? Add it so we find you faster.
          </button>
        )}
        {error ? (
          <p className="ev-alert" role="alert">
            {error}
          </p>
        ) : null}
        <button className="ev-btn" type="submit" disabled={submitting}>
          {submitting ? 'Checking in…' : 'I’m here'}
        </button>
        {savedTicket ? (
          <Link className="public__link-button" to={ticketPath(slug, savedTicket)}>
            Already checked in on this phone? Show my ticket.
          </Link>
        ) : null}
      </form>
    </PublicShell>
  );
}
