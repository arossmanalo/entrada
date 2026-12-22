import type { PublicEvent } from '../../api/types';
import { QrImage } from '../../components/QrImage';
import { RollingNumber } from '../../components/RollingNumber';
import { eventLockup } from '../../lib/eventLockup';
import { formatEventDate } from '../../lib/time';
import { FitBox, FitText, Foil } from '../stage/FitText';
import { Ornament } from '../stage/Ornament';
import './TitleCard.css';

/** How many of the latest arrivals are named beside the count. */
const NAMED = 3;

/** The event's name as the backdrop's centrepiece, built around its number when it has one. */
function EventName({ name }: { name: string }) {
  const lockup = eventLockup(name);
  if (!lockup) return <FitText className="title-card__fit write-in" text={name} aspect={2.4} foil />;
  return (
    <FitBox className="title-card__fit write-in">
      {lockup.before ? <span className="lockup__side">{lockup.before} </span> : null}
      <span className="lockup__number">
        <Foil>{lockup.number}</Foil>
        {lockup.suffix ? (
          <span className="lockup__suffix">
            <Foil>{lockup.suffix}</Foil>
          </span>
        ) : null}
      </span>
      {lockup.after ? <span className="lockup__side"> {lockup.after}</span> : null}
    </FitBox>
  );
}

export type TitleCardEvent = Pick<PublicEvent, 'name' | 'startsAt' | 'venue' | 'timezone' | 'checkedInCount'>;

/**
 * What stands behind the evening between activities: the event's name as large as the card
 * allows. The count, the latest names and the check-in code keep to the lower corners, clear of
 * whoever is on stage in the middle.
 */
export function TitleCard({
  event,
  logo,
  latest,
  qrUrl,
}: {
  event: TitleCardEvent;
  logo: string | null;
  /** First names, newest first. */
  latest: readonly string[];
  /** Null when guests can't check themselves in from the screen. */
  qrUrl: string | null;
}) {
  const count = event.checkedInCount;
  const when = event.startsAt ? formatEventDate(event.startsAt, event.timezone) : null;
  const details = [when, event.venue].filter((part): part is string => Boolean(part));

  return (
    <div className="title-card">
      {logo ? <img className="title-card__logo" src={logo} alt="" /> : null}
      <h1 className="title-card__name">
        <EventName key={event.name} name={event.name} />
      </h1>

      <div className="title-card__foot">
        <section className="title-card__count" aria-live="polite">
          {count > 0 ? (
            <>
              <RollingNumber className="title-card__number" value={count} />
              <span>{count === 1 ? 'guest is here' : 'guests are here'}</span>
              <span className="title-card__latest">{latest.slice(0, NAMED).join(', ')}</span>
            </>
          ) : null}
        </section>
        <div className="title-card__details">
          <Ornament />
          {details.map((part) => (
            <p key={part}>{part}</p>
          ))}
        </div>
        <div className="title-card__qr">
          {qrUrl ? (
            <>
              <span className="wall__code">
                <QrImage value={qrUrl} size={280} label="QR code to the check-in page" />
              </span>
              <p>Scan to check in</p>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
