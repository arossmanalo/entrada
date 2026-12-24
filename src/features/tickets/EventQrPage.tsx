import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useParams, useSearchParams } from 'react-router';
import { getEvent } from '../../api/events';
import { useResource } from '../../hooks/useResource';
import { checkInUrl as venueCheckInUrl } from '../../lib/checkInLink';
import { shortUrl } from '../../lib/shortUrl';
import { EntranceSign } from './EntranceSign';
import './EventQrPage.css';

/** A sign still missing a picture after this long prints with plain lettering in its place. */
const LONGEST_WAIT_MS = 6000;
const LOOK_AGAIN_MS = 100;

/** Resolves once the fonts, the solid letters and the gold are all on the sign. */
async function signDrawn(): Promise<void> {
  await document.fonts.ready;
  const until = performance.now() + LONGEST_WAIT_MS;
  const unfinished = () =>
    document.querySelector('.gold:not([data-painted]), .solid .fit__line:not([data-solid])') !== null ||
    Array.from(document.images).some((image) => !image.complete);
  while (unfinished() && performance.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN_MS));
  }
}

/** Whether the browser is printing right now, from its own menu too. */
function usePrinting(): boolean {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    // The browser takes its picture of the page as soon as these return.
    const start = () => flushSync(() => setPrinting(true));
    const stop = () => setPrinting(false);
    window.addEventListener('beforeprint', start);
    window.addEventListener('afterprint', stop);
    return () => {
      window.removeEventListener('beforeprint', start);
      window.removeEventListener('afterprint', stop);
    };
  }, []);
  return printing;
}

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
  const printing = usePrinting();

  const printWhenDrawn = useCallback(() => {
    if (!printOnLoad || printed.current) return;
    printed.current = true;
    void signDrawn().then(() => window.print());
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
  return (
    <EntranceSign
      event={event}
      checkInUrl={checkInUrl}
      // Typing the link works only without a code, so the sign shows it only then.
      typedUrl={event.checkinCode ? null : shortUrl(checkInUrl)}
      paper={printOnLoad || printing}
      onCodeReady={printWhenDrawn}
    />
  );
}
