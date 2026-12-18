import { useCallback, useEffect } from 'react';
import { useParams } from 'react-router';
import { getPublicEvent, getRecentArrivals } from '../../api/public';
import { assetUrl } from '../../api/storage';
import { EventThemeScope } from '../../components/EventThemeScope';
import { QrImage } from '../../components/QrImage';
import { useResource } from '../../hooks/useResource';
import { PublicMessage } from '../checkin/PublicShell';
import { useWallPing } from './useWallPing';
import './WallPage.css';

const SHOWN = 10;
const PINGS = ['check_in'];
/** The ping is the fast path; this resync covers missed messages and reconnects. */
const RESYNC_MS = 30_000;

export function WallPage() {
  const { slug = '' } = useParams();
  const load = useCallback(async () => {
    const [event, arrivals] = await Promise.all([getPublicEvent(slug), getRecentArrivals(slug, SHOWN)]);
    return { event, arrivals };
  }, [slug]);
  const data = useResource(load);
  const { reload } = data;

  useEffect(() => {
    const timer = setInterval(() => void reload(), RESYNC_MS);
    return () => clearInterval(timer);
  }, [reload]);

  useWallPing(slug, PINGS, () => void reload());

  if (!data.data) {
    return <PublicMessage title={data.error ? 'Couldn’t load the wall' : 'Loading…'}>{data.error ? <p>{data.error}</p> : null}</PublicMessage>;
  }
  const event = data.data.event;
  if (!event) {
    return (
      <PublicMessage title="Event not found">
        <p>The wall works once the event is open. Check the link or the event status.</p>
      </PublicMessage>
    );
  }

  const logo = assetUrl(event.logoPath);
  const checkInUrl = `${window.location.origin}/e/${event.slug}`;
  const canSelfCheckIn = event.status === 'open' && event.selfCheckinEnabled;
  const count = event.checkedInCount;
  const arrivals = data.data.arrivals.map((arrival) => ({
    key: `${arrival.checkedInAt}-${arrival.firstName}`,
    firstName: arrival.firstName,
  }));

  return (
    <EventThemeScope theme={event.theme} className="wall">
      <header className="wall__head">
        {logo ? <img className="wall__logo" src={logo} alt="" /> : null}
        <h1 className="wall__title">{event.name}</h1>
      </header>

      <section className="wall__count" aria-live="polite">
        <span className="wall__number">{count.toLocaleString('en-PH')}</span>
        <span className="wall__label">{count === 1 ? 'guest has arrived' : 'guests have arrived'}</span>
      </section>

      <section className="wall__arrivals" aria-label="Latest arrivals">
        <p className="wall__arrivals-title">Just arrived</p>
        {arrivals.length === 0 ? <p className="wall__waiting">The first name appears here as soon as someone checks in.</p> : null}
        <ol className="wall__list">
          {arrivals.map((arrival, index) => (
            <li key={arrival.key} className={index === 0 ? 'wall__name wall__name--new' : 'wall__name'}>
              {arrival.firstName}
            </li>
          ))}
        </ol>
      </section>

      {canSelfCheckIn ? (
        <aside className="wall__qr">
          <div className="wall__qr-code">
            <QrImage value={checkInUrl} size={168} label="QR code to the check-in page" />
          </div>
          <div>
            <p className="wall__qr-title">Scan to check in</p>
            <p className="wall__qr-url">{checkInUrl.replace(/^https?:\/\//, '')}</p>
          </div>
        </aside>
      ) : null}
    </EventThemeScope>
  );
}
