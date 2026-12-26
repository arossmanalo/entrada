import type { EventRow } from '../../api/types';
import { assetUrl } from '../../api/storage';
import { QrImage } from '../../components/QrImage';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { splitAtNumber } from '../../lib/eventNumber';
import { eventDay, formatEventDate } from '../../lib/time';
import { FitText } from '../stage/FitText';
import { StageName } from '../stage/StageName';
import { StageSet } from '../stage/StageSet';
import { EventDay, NameAroundNumber } from '../wall/ScriptTitleCard';
import './EntranceSign.css';

/** From here on the screen is upright enough for the code to go under the name. */
const UPRIGHT = '(max-aspect-ratio: 3/4)';

/**
 * The sign at the entrance, on the same set as the event's main screen: the check-in code stands
 * in front of the sun, or beside the number on the charcoal wall. `paper` lays it out on an A4
 * sheet, in the size it prints at.
 */
export function EntranceSign({
  event,
  checkInUrl,
  typedUrl,
  paper,
  onCodeReady,
}: {
  event: EventRow;
  checkInUrl: string;
  /** The link as people type it; null when only the code lets guests in. */
  typedUrl: string | null;
  paper: boolean;
  onCodeReady: () => void;
}) {
  const upright = useMediaQuery(UPRIGHT) || paper;
  const scripted = event.theme.design === 'gold-script';
  const numbered = scripted ? splitAtNumber(event.name) : null;
  const logo = assetUrl(event.logoPath);
  const kinds = [upright && 'sign--tall', scripted && 'sign--script', numbered && 'sign--numbered', typedUrl && 'sign--typed'];

  return (
    <StageSet
      theme={event.theme}
      view={upright ? 'sign-tall' : 'sign'}
      digits={numbered?.number}
      ending={numbered?.ending}
      className={paper ? 'sign-paper' : undefined}
    >
      <main className={['sign', ...kinds].filter(Boolean).join(' ')}>
        <div className="sign__event">
          {logo ? <img className="sign__logo" src={logo} alt="" /> : null}
          <p className="sign__name">
            {numbered ? (
              <NameAroundNumber name={event.name} before={numbered.before} after={numbered.after} />
            ) : (
              <StageName text={event.name} aspect={scripted ? 3.6 : 7} maxLines={scripted ? 3 : 2} />
            )}
          </p>
          <EventTime event={event} scripted={scripted} />
        </div>
        <div className="sign__ask">
          <h1 className="sign__title">
            {scripted ? (
              <StageName text="Scan to check in" aspect={upright ? 8 : 2.4} maxLines={upright ? 1 : 2} />
            ) : (
              <FitText text="Scan to check in" aspect={upright ? 8 : 2.4} align={upright ? 'centre' : 'start'} />
            )}
          </h1>
          <ol className="sign__steps">
            <li>Open your phone’s camera</li>
            <li>Point it at the code</li>
            <li>Type your name and you’re in</li>
          </ol>
        </div>
        <figure className="sign__code">
          <QrImage value={checkInUrl} size={640} label={`QR code to check in to ${event.name}`} onReady={onCodeReady} />
          {typedUrl ? <figcaption className="sign__url">{typedUrl}</figcaption> : null}
        </figure>
      </main>
    </StageSet>
  );
}

function EventTime({ event, scripted }: { event: EventRow; scripted: boolean }) {
  if (scripted) {
    const day = eventDay(event.startsAt, event.timezone);
    return day ? <EventDay {...day} /> : null;
  }
  const when = event.startsAt ? formatEventDate(event.startsAt, event.timezone) : null;
  const details = [when, event.venue].filter((part): part is string => Boolean(part)).join(' at ');
  return details ? <p className="sign__details">{details}</p> : null;
}
