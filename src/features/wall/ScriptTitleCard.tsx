import type { ReactNode } from 'react';
import { splitAtNumber } from '../../lib/eventNumber';
import { balanceLines } from '../../lib/fitLines';
import { eventDay } from '../../lib/time';
import { FitText } from '../stage/FitText';
import { StageName } from '../stage/StageName';
import type { TitleCardEvent } from './TitleCard';
import './ScriptTitleCard.css';

/** More words than this are broken over two lines, the second set in like the family's sign. */
const ONE_LINE = 18;

/**
 * The arrivals in the Gold script design: the event's number stands on the wall behind, so the
 * rest of its name, its day and the host's line are set around it. Without a number the name takes
 * the stage in solid letters.
 */
export function ScriptTitleCard({
  event,
  logo,
  line,
  corner,
}: {
  event: TitleCardEvent;
  logo: string | null;
  line: string;
  /** How many guests are here, and the check-in code. */
  corner: ReactNode;
}) {
  const name = splitAtNumber(event.name);
  const day = eventDay(event.startsAt, event.timezone);

  return (
    <div className={`title-card script-title${name ? '' : ' script-title--name'}`}>
      {name ? (
        <div className="script-title__event">
          <h1>
            <NameAroundNumber name={event.name} before={name.before} after={name.after} />
          </h1>
          {day ? <EventDay {...day} /> : null}
          {logo ? <img className="script-title__logo" src={logo} alt="" /> : null}
        </div>
      ) : (
        <div className="script-title__stage">
          <h1 className="script-title__name">
            <StageName text={event.name} aspect={3.4} maxLines={3} />
          </h1>
          {day ? <EventDay {...day} /> : null}
        </div>
      )}
      {line ? (
        <p className="script-title__line">
          {balanceLines(line, line.length > ONE_LINE ? 2 : 1).map((part, index) => (
            <span key={index}>{part} </span>
          ))}
        </p>
      ) : null}
      {corner}
    </div>
  );
}

/** The rest of an event's name, for when its number stands on the wall. Goes in a heading or line. */
export function NameAroundNumber({ name, before, after }: { name: string; before: string; after: string }) {
  const [headline, rest] = before ? [before, after] : [after, ''];
  return (
    <span className="script-title__around">
      <span className="visually-hidden">{name}</span>
      <span className="script-title__headline" aria-hidden="true">
        <FitText text={headline} aspect={4.2} maxLines={2} align="start" />
      </span>
      {rest ? (
        <span className="script-title__rest" aria-hidden="true">
          <FitText text={rest} aspect={8.6} maxLines={2} align="start" />
        </span>
      ) : null}
    </span>
  );
}

export function EventDay({ day, month, year }: { day: string; month: string; year: string }) {
  return (
    <p className="script-title__day">
      <span className="script-title__date">{day}</span>{' '}
      <span className="script-title__month">
        {month} <span>{year}</span>
      </span>
    </p>
  );
}
