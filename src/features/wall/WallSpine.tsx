import type { PublicEvent } from '../../api/types';
import { KineticText } from '../../components/KineticText';
import { QrImage } from '../../components/QrImage';
import { RollingNumber } from '../../components/RollingNumber';
import { formatEventDate } from '../../lib/time';

/** Names longer than this are set a size smaller so the count and the code keep their room. */
const LONG_NAME = 24;

/**
 * The poster down the left of every main screen scene: the event's name set large on its own
 * colour, when and where, how many have arrived, and the code to check in with. It stays
 * put while the activity beside it changes, so the room always knows whose evening it is.
 */
export function WallSpine({
  event,
  logo,
  qrUrl,
  showQrUrl,
}: {
  event: PublicEvent;
  logo: string | null;
  /** Null when guests can't check themselves in from the screen. */
  qrUrl: string | null;
  showQrUrl: boolean;
}) {
  const count = event.checkedInCount;
  const when = event.startsAt ? formatEventDate(event.startsAt, event.timezone) : null;
  const details = [when, event.venue].filter((part): part is string => Boolean(part));

  return (
    <aside className="wall__spine">
      <div className="wall__brand">
        {logo ? <img className="wall__logo" src={logo} alt="" /> : null}
        <h1 className={event.name.length > LONG_NAME ? 'wall__title wall__title--long' : 'wall__title'}>
          <KineticText text={event.name} />
        </h1>
        {details.length > 0 ? (
          <p className="wall__details">
            {details.map((part) => (
              <span key={part}>{part}</span>
            ))}
          </p>
        ) : null}
      </div>

      <section className="wall__count" aria-live="polite">
        <RollingNumber className="wall__number" value={count} />
        <span className="wall__label">{count === 1 ? 'guest has arrived' : 'guests have arrived'}</span>
      </section>

      {qrUrl ? (
        <div className="wall__qr">
          <div className="wall__qr-code">
            <QrImage value={qrUrl} size={280} label="QR code to the check-in page" />
          </div>
          <div className="wall__qr-text">
            <p className="wall__qr-title">Scan to check in</p>
            {showQrUrl ? <p className="wall__qr-url">{qrUrl.replace(/^https?:\/\//, '')}</p> : null}
          </div>
        </div>
      ) : null}
    </aside>
  );
}
