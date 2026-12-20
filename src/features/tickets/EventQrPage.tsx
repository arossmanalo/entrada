import { useCallback, useRef } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { getEvent } from '../../api/events';
import { assetUrl } from '../../api/storage';
import { EventThemeScope } from '../../components/EventThemeScope';
import { QrImage } from '../../components/QrImage';
import { useResource } from '../../hooks/useResource';
import { checkInUrl as venueCheckInUrl } from '../../lib/checkInLink';
import { formatEventDate } from '../../lib/time';
import './EventQrPage.css';

/**
 * The entrance sign: shown full screen on a display at the entrance, or printed. Guests scan
 * its QR to open the event's check-in page. Nothing for the host is on it; printing and the
 * QR download live in the event's admin. Opened with ?print=1, it prints once it's drawn.
 */
export function EventQrPage() {
  const { eventId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const printOnLoad = searchParams.get('print') === '1';
  const load = useCallback(() => getEvent(eventId), [eventId]);
  const data = useResource(load);
  const printed = useRef(false);

  const printWhenDrawn = useCallback(() => {
    if (!printOnLoad || printed.current) return;
    printed.current = true;
    // Wait for the event font too, or the sign prints in the fallback font.
    void document.fonts.ready.then(() => window.print());
  }, [printOnLoad]);

  if (!data.data) {
    return (
      <main className="event-qr__loading">
        {data.error ? (
          <div className="notice notice--error" role="alert">
            <p>Couldn’t load the event. {data.error}</p>
            <button className="btn btn--small" type="button" onClick={() => void data.reload()}>
              Try again
            </button>
          </div>
        ) : (
          <p className="muted">Loading…</p>
        )}
      </main>
    );
  }

  const event = data.data;
  const checkInUrl = venueCheckInUrl(window.location.origin, event.slug, event.checkinCode);
  // Typing the link works only without a code, so the sign shows it only then.
  const shortUrl = event.checkinCode ? null : checkInUrl.replace(/^https?:\/\//, '');
  const logo = assetUrl(event.logoPath);

  return (
    <EventThemeScope theme={event.theme} className="event-qr event-stage">
      <article className="event-qr__sign">
        <div className="event-qr__info">
          <header className="event-qr__head">
            {logo ? <img src={logo} alt="" className="event-qr__logo" /> : null}
            <p className="event-qr__event">{event.name}</p>
            {event.startsAt || event.venue ? (
              <p className="event-qr__date">
                {[event.startsAt ? formatEventDate(event.startsAt, event.timezone) : null, event.venue]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            ) : null}
          </header>
          <h1 className="event-qr__title">Scan to check in</h1>
          <ol className="event-qr__steps">
            <li>Open your phone’s camera</li>
            <li>Point it at the code</li>
            <li>Type your name and you’re in</li>
          </ol>
        </div>
        <figure className="event-qr__code-block">
          <div className="event-qr__code">
            <QrImage
              value={checkInUrl}
              size={640}
              label={`QR code to check in to ${event.name}`}
              onReady={printWhenDrawn}
            />
          </div>
          {shortUrl ? <figcaption className="event-qr__url">{shortUrl}</figcaption> : null}
        </figure>
      </article>
    </EventThemeScope>
  );
}
