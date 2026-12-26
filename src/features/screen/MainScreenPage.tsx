import { useCallback } from 'react';
import { useParams } from 'react-router';
import { getEvent } from '../../api/events';
import { useResource } from '../../hooks/useResource';
import { SoundSwitch } from '../raffle/audio/SoundSwitch';
import { WallView } from '../wall/WallPage';
import { RaffleScreen } from './RaffleScreen';

/**
 * The event's one main screen, opened signed in on the computer that drives the projector.
 * It only displays: the host switches it between the arrivals, polls, quiz, bingo, the
 * raffle and the rest from the admin tabs, and guests' phones follow along.
 */
export function MainScreenPage() {
  const { eventId = '' } = useParams();
  const load = useCallback(() => getEvent(eventId), [eventId]);
  const event = useResource(load);

  if (!event.data) {
    return (
      <main className="stage-loading">
        {event.error ? (
          <div className="notice notice--error" role="alert">
            <p>Couldn’t open the main screen. {event.error}</p>
            <button className="btn btn--small" type="button" onClick={() => void event.reload()}>
              Try again
            </button>
          </div>
        ) : (
          <p>Loading the main screen…</p>
        )}
      </main>
    );
  }

  const { slug, checkinCode } = event.data;
  return (
    <WallView
      eventId={eventId}
      slug={slug}
      checkInCode={checkinCode}
      raffle={(onScreen) => (
        <>
          <RaffleScreen eventId={eventId} slug={slug} onScreen={onScreen} />
          <SoundSwitch />
        </>
      )}
    />
  );
}
