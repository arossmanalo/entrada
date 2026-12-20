import { useCallback } from 'react';
import { Link } from 'react-router';
import { ChevronRight, Plus } from 'lucide-react';
import { listEvents } from '../../api/events';
import { Guilloche } from '../../components/Guilloche';
import { useResource } from '../../hooks/useResource';
import { formatEventDate } from '../../lib/time';
import { StatusTag } from './StatusTag';
import './EventsPage.css';

export function EventsPage() {
  const load = useCallback(() => listEvents(), []);
  const events = useResource(load);
  // Each event's serial follows the order it was created in, like notes off a press.
  const serials = new Map(
    [...(events.data ?? [])]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((event, index) => [event.id, String(index + 1).padStart(3, '0')]),
  );

  return (
    <>
      <header className="page-band">
        <Guilloche className="page-band__rosette" />
        <div className="page-band__title">
          <h1>Events</h1>
          {events.data && events.data.length > 0 ? (
            <p>
              {events.data.length} {events.data.length === 1 ? 'event' : 'events'}
            </p>
          ) : null}
        </div>
        <Link className="btn btn--primary" to="/admin/new">
          <Plus size={18} aria-hidden="true" />
          New event
        </Link>
      </header>
      <main className="admin-page">

        {events.error ? (
          <div className="notice notice--error" role="alert">
            <p>Couldn’t load your events. {events.error}</p>
            <button className="btn btn--small" type="button" onClick={() => void events.reload()}>
              Try again
            </button>
          </div>
        ) : null}

        {events.data === null && events.status === 'loading' ? <p className="muted">Loading events…</p> : null}

        {events.data?.length === 0 ? (
          <div className="empty">
            <h3>No events yet</h3>
            <p>Create an event to get a check-in page and a main screen with the raffle, in its own colours.</p>
            <Link className="btn btn--primary" to="/admin/new">
              Create your first event
            </Link>
          </div>
        ) : null}

        {events.data && events.data.length > 0 ? (
          <ul className="event-list">
            {events.data.map((event) => (
              <li key={event.id}>
                <Link to={`/admin/e/${event.id}`} className="event-list__row">
                  <span className="event-list__serial serial">No. {serials.get(event.id)}</span>
                  <span className="event-list__main">
                    <span className="event-list__name">{event.name}</span>
                    <span className="event-list__meta">
                      {formatEventDate(event.startsAt, event.timezone)}
                      {event.venue ? ` · ${event.venue}` : ''}
                    </span>
                  </span>
                  <span className="event-list__colours" aria-hidden="true">
                    <span style={{ background: event.theme.background }} />
                    <span style={{ background: event.theme.primary }} />
                    <span style={{ background: event.theme.accent }} />
                  </span>
                  <StatusTag status={event.status} />
                  <ChevronRight className="event-list__go" size={20} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </main>
    </>
  );
}
