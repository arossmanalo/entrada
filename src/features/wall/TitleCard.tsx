import type { PublicEvent } from '../../api/types';
import { QrImage } from '../../components/QrImage';
import { RollingNumber } from '../../components/RollingNumber';
import { formatEventDate } from '../../lib/time';
import { FitText } from '../stage/FitText';
import { useStageDesign } from '../stage/stageLight';
import { ScriptTitleCard } from './ScriptTitleCard';
import './TitleCard.css';

export type TitleCardEvent = Pick<PublicEvent, 'name' | 'startsAt' | 'venue' | 'timezone' | 'checkedInCount'>;

/**
 * What stands behind the evening between activities. The event's number, if its name has one,
 * is part of the set itself, so the name keeps to the foot of the picture; without a number the
 * name takes the stage instead. The check-in code stays in the corner, clear of the middle.
 */
export function TitleCard({
  event,
  logo,
  hasNumber,
  line,
  qrUrl,
}: {
  event: TitleCardEvent;
  logo: string | null;
  /** Whether the set is showing the event's number. */
  hasNumber: boolean;
  /** The host's few words, for the design that has a place for them. */
  line: string;
  /** Null when guests can't check themselves in from the screen. */
  qrUrl: string | null;
}) {
  const design = useStageDesign();
  const count = event.checkedInCount;
  const when = event.startsAt ? formatEventDate(event.startsAt, event.timezone) : null;
  const details = [when, event.venue].filter((part): part is string => Boolean(part)).join(' at ');

  const corner = (
    <div className="title-card__corner">
      <section className="title-card__count" aria-live="polite">
        {count > 0 ? (
          <>
            <RollingNumber className="title-card__number" value={count} />
            <span>{count === 1 ? 'guest is here' : 'guests are here'}</span>
          </>
        ) : null}
        {qrUrl ? <span className="title-card__scan">Scan to check in</span> : null}
      </section>
      {qrUrl ? (
        <span className="wall__code">
          <QrImage value={qrUrl} size={280} label="QR code to the check-in page" />
        </span>
      ) : null}
    </div>
  );

  if (design === 'gold-script') return <ScriptTitleCard event={event} logo={logo} line={line} corner={corner} />;
  return (
    <div className={`title-card${hasNumber ? '' : ' title-card--name'}`}>
      {logo ? <img className="title-card__logo" src={logo} alt="" /> : null}
      <div className="title-card__event">
        <h1 className="title-card__name">
          <FitText
            key={event.name}
            text={event.name}
            aspect={hasNumber ? 7 : 3}
            maxLines={hasNumber ? 2 : 3}
            align={hasNumber ? 'start' : 'centre'}
          />
        </h1>
        {details ? <p className="title-card__details">{details}</p> : null}
      </div>
      {corner}
    </div>
  );
}
