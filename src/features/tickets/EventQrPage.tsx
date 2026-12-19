import { useCallback, useState } from 'react';
import { useParams } from 'react-router';
import { Download, Printer } from 'lucide-react';
import QRCode from 'qrcode';
import { getEvent } from '../../api/events';
import { errorMessage } from '../../api/errors';
import { assetUrl } from '../../api/storage';
import { EventThemeScope } from '../../components/EventThemeScope';
import { QrImage } from '../../components/QrImage';
import { useResource } from '../../hooks/useResource';
import { checkInUrl as venueCheckInUrl } from '../../lib/checkInLink';
import { downloadBlob } from '../../lib/download';
import { safeFileName } from '../../lib/export/csv';
import { formatEventDate } from '../../lib/time';
import './EventQrPage.css';

/** Large enough to stay sharp on a printed poster or a projected slide. */
const DOWNLOAD_PX = 1200;

/** Printable sign for the entrance: guests scan it to open the event's check-in page. */
export function EventQrPage() {
  const { eventId = '' } = useParams();
  const load = useCallback(() => getEvent(eventId), [eventId]);
  const data = useResource(load);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!data.data) {
    return (
      <main className="event-qr__toolbar">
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

  async function downloadImage() {
    if (downloading) return;
    setDownloading(true);
    setError(null);
    try {
      const dataUrl = await QRCode.toDataURL(checkInUrl, {
        width: DOWNLOAD_PX,
        margin: 2,
        errorCorrectionLevel: 'M',
      });
      const blob = await (await fetch(dataUrl)).blob();
      downloadBlob(blob, `${safeFileName(event.name)}-check-in-qr.png`);
    } catch (downloadError: unknown) {
      setError(`Couldn’t create the image. ${errorMessage(downloadError)}`);
    } finally {
      setDownloading(false);
    }
  }

  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
  const warning = isLocal
    ? 'This QR points to this computer (localhost), which guests’ phones can’t open. Print it from the online address of the app.'
    : event.status === 'draft'
      ? 'This event is still a draft. The QR works once you set the event to Open.'
      : event.status === 'closed'
        ? 'This event is closed, so scanning shows “Check-in has closed”.'
        : !event.selfCheckinEnabled
          ? 'Self check-in is off for this event, so scanning tells guests to go to the desk.'
          : null;

  return (
    <>
      <div className="event-qr__toolbar">
        <h1>Sign-in page for {event.name}</h1>
        <p className="muted">
          Print this and put it at the entrance. Guests scan it with their phone and type their name
          once. This QR is the only way guests can check themselves in, so keep it at the venue.
        </p>
        {warning ? <p className="notice notice--warn">{warning}</p> : null}
        {error ? (
          <p className="notice notice--error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="event-qr__controls">
          <button className="btn btn--primary" type="button" onClick={() => window.print()}>
            <Printer size={18} aria-hidden="true" />
            Print sign
          </button>
          <button
            className="btn"
            type="button"
            disabled={downloading}
            onClick={() => void downloadImage()}
          >
            <Download size={18} aria-hidden="true" />
            {downloading ? 'Preparing…' : 'Download QR image'}
          </button>
        </div>
      </div>

      <EventThemeScope theme={event.theme} className="event-qr">
        <article className="event-qr__sign">
          <header className="event-qr__head">
            {logo ? <img src={logo} alt="" className="event-qr__logo" /> : null}
            <p className="event-qr__event">{event.name}</p>
            <p className="event-qr__date">
              {formatEventDate(event.startsAt, event.timezone)}
              {event.venue ? ` · ${event.venue}` : ''}
            </p>
          </header>
          <h2 className="event-qr__title">Scan to check in</h2>
          <div className="event-qr__code">
            <QrImage value={checkInUrl} size={320} label={`QR code to check in to ${event.name}`} />
          </div>
          {shortUrl ? <p className="event-qr__url">{shortUrl}</p> : null}
        </article>
      </EventThemeScope>
    </>
  );
}
