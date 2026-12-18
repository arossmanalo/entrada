import { useCallback } from 'react';
import { Link } from 'react-router';
import { Plus } from 'lucide-react';
import { listEvents } from '../../api/events';
import { useResource } from '../../hooks/useResource';
import { formatEventDate } from '../../lib/time';
import { StatusTag } from './StatusTag';
import './EventsPage.css';

export function EventsPage() {
  const load = useCallback(() => listEvents(), []);
  const events = useResource(load);

  return (
    <main className="admin-page">
      <div className="admin-page__head">
        <h1>Events</h1>
        <Link className="btn btn--primary" to="/admin/new">
          <Plus size={18} aria-hidden="true" />
          New event
        </Link>
      </div>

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
          <p>Create an event to get a check-in link, a welcome wall and a raffle stage in its own colours.</p>
          <Link className="btn btn--primary" to="/admin/new">
            Create your first event
          </Link>
        </div>
      ) : null}

      {events.data && events.data.length > 0 ? (
        <ul className="event-list">
          {events.data.map((event) => (
            <li key={event.id} className="event-list__row">
              <span className="event-list__swatch" style={{ background: event.theme.primary }} aria-hidden="true" />
              <div className="event-list__main">
                <Link to={`/admin/e/${event.id}`} className="event-list__name">
                  {event.name}
                </Link>
                <span className="event-list__meta">
                  {formatEventDate(event.startsAt, event.timezone)}
                  {event.venue ? ` · ${event.venue}` : ''}
                </span>
              </div>
              <StatusTag status={event.status} />
            </li>
          ))}
        </ul>
      ) : null}
    </main>
  );
}
