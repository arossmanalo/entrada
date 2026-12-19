import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { Download, Maximize, Minimize, Printer } from 'lucide-react';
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

/**
 * The sign-in page: shown full screen on a display at the entrance, or printed. Guests scan
 * its QR to open the event's check-in page.
 */
export function EventQrPage() {
  const { eventId = '' } = useParams();
  const load = useCallback(() => getEvent(eventId), [eventId]);
  const data = useResource(load);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = useRecentActivity(CONTROLS_IDLE_MS);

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
    <EventThemeScope theme={event.theme} className={`event-qr${active ? '' : ' event-qr--idle'}`}>
      <DisplayControls
        title={`Sign-in page for ${event.name}`}
        visible={active || error !== null}
        warning={warning}
        error={error}
      >
        <FullScreenButton />
        <button className="btn btn--small" type="button" onClick={() => window.print()}>
          <Printer size={16} aria-hidden="true" />
          Print sign
        </button>
        <button className="btn btn--small" type="button" disabled={downloading} onClick={() => void downloadImage()}>
          <Download size={16} aria-hidden="true" />
          {downloading ? 'Preparing…' : 'Download QR image'}
        </button>
      </DisplayControls>

      <article className="event-qr__sign">
        <div className="event-qr__info">
          <header className="event-qr__head">
            {logo ? <img src={logo} alt="" className="event-qr__logo" /> : null}
            <p className="event-qr__event">{event.name}</p>
            <p className="event-qr__date">
              {formatEventDate(event.startsAt, event.timezone)}
              {event.venue ? ` · ${event.venue}` : ''}
            </p>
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
            <QrImage value={checkInUrl} size={640} label={`QR code to check in to ${event.name}`} />
          </div>
          {shortUrl ? <figcaption className="event-qr__url">{shortUrl}</figcaption> : null}
        </figure>
      </article>
    </EventThemeScope>
  );
}

/** How long the host's buttons stay on the display after the mouse or keyboard was last used. */
const CONTROLS_IDLE_MS = 3000;

/** True while the mouse or keyboard was used in the last `idleMs`. */
function useRecentActivity(idleMs: number): boolean {
  const [active, setActive] = useState(true);

  useEffect(() => {
    let timer = window.setTimeout(() => setActive(false), idleMs);
    function wake() {
      setActive(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setActive(false), idleMs);
    }
    const events = ['mousemove', 'pointerdown', 'keydown'] as const;
    for (const name of events) window.addEventListener(name, wake);
    return () => {
      window.clearTimeout(timer);
      for (const name of events) window.removeEventListener(name, wake);
    };
  }, [idleMs]);

  return active;
}

/**
 * The host's buttons float over the display and fade out, with the mouse pointer, when nobody
 * is using the mouse or keyboard, so the screen at the entrance shows only the sign.
 */
function DisplayControls({
  title,
  visible,
  warning,
  error,
  children,
}: {
  title: string;
  visible: boolean;
  warning: string | null;
  error: string | null;
  children: ReactNode;
}) {
  return (
    <div className={`event-qr__controls${visible ? ' event-qr__controls--on' : ''}`}>
      <p className="event-qr__controls-title">{title}</p>
      {warning ? <p className="notice notice--warn">{warning}</p> : null}
      {error ? (
        <p className="notice notice--error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="event-qr__buttons">{children}</div>
    </div>
  );
}

function FullScreenButton() {
  const [fullScreen, setFullScreen] = useState(() => document.fullscreenElement !== null);

  useEffect(() => {
    const sync = () => setFullScreen(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  function toggle() {
    const change = fullScreen ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    // Browsers refuse full screen in some frames and kiosks; the page still works as it is.
    change.catch(() => undefined);
  }

  return (
    <button className="btn btn--small btn--primary" type="button" onClick={toggle}>
      {fullScreen ? <Minimize size={16} aria-hidden="true" /> : <Maximize size={16} aria-hidden="true" />}
      {fullScreen ? 'Exit full screen' : 'Full screen'}
    </button>
  );
}
