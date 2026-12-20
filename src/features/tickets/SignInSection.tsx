import { useState } from 'react';
import { Download, ExternalLink, Printer } from 'lucide-react';
import QRCode from 'qrcode';
import { errorMessage } from '../../api/errors';
import type { EventRow } from '../../api/types';
import { checkInUrl } from '../../lib/checkInLink';
import { downloadBlob } from '../../lib/download';
import { safeFileName } from '../../lib/export/csv';

/** Large enough to stay sharp on a printed poster or a projected slide. */
const DOWNLOAD_PX = 1200;

/** Why the sign won't let guests in right now, if anything stops it. */
function signWarning(event: EventRow): string | null {
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname)) {
    return 'This QR points to this computer (localhost), which guests’ phones can’t open. Open the entrance sign from the online address of the app.';
  }
  if (event.status === 'draft') return 'This event is still a draft. The QR works once you set the event to Open.';
  if (event.status === 'closed') return 'This event is closed, so scanning shows “Check-in has closed”.';
  if (!event.selfCheckinEnabled) {
    return 'Guest self check-in is off, so scanning tells guests to see you at the entrance.';
  }
  return null;
}

/** The host's controls for the entrance display, kept here so the display itself stays clean. */
export function SignInSection({ event }: { event: EventRow }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const warning = signWarning(event);
  const pagePath = `/admin/e/${event.id}/qr`;

  async function downloadImage() {
    if (downloading) return;
    setDownloading(true);
    setError(null);
    try {
      const dataUrl = await QRCode.toDataURL(checkInUrl(window.location.origin, event.slug, event.checkinCode), {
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

  return (
    <section className="section">
      <h2>Entrance sign</h2>
      <p className="muted">
        The screen at the entrance. Guests scan its QR with their phone and type their name once. It’s the only
        way guests can check themselves in, so keep it at the venue. On the entrance screen, press F11 to show it
        full screen.
      </p>
      {warning ? <p className="notice notice--warn">{warning}</p> : null}
      {error ? (
        <p className="notice notice--error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="export__buttons">
        <a className="btn btn--primary" href={pagePath} target="_blank" rel="noreferrer">
          <ExternalLink size={18} aria-hidden="true" />
          Open entrance sign
        </a>
        <a className="btn" href={`${pagePath}?print=1`} target="_blank" rel="noreferrer">
          <Printer size={18} aria-hidden="true" />
          Print sign
        </a>
        <button className="btn" type="button" disabled={downloading} onClick={() => void downloadImage()}>
          <Download size={18} aria-hidden="true" />
          {downloading ? 'Preparing…' : 'Download QR image'}
        </button>
      </div>
    </section>
  );
}
