import { useCallback } from 'react';
import { Link, Outlet, useLocation, useParams } from 'react-router';
import { ArrowLeft, FileText, Monitor, Printer, UserCheck } from 'lucide-react';
import { Skeleton } from '../../components/Skeleton';
import { getEvent } from '../../api/events';
import type { EventRow } from '../../api/types';
import { useResource } from '../../hooks/useResource';
import { formatEventDate } from '../../lib/time';
import { MainScreenLink } from '../screen/MainScreenLink';
import type { EventContext } from './eventContext';
import { LiveConnections } from './LiveConnections';
import { SectionBar } from './SectionBar';
import { SoundControl } from './SoundControl';
import { StatusTag } from './StatusTag';
import './EventLayout.css';

export function EventLayout() {
  const { eventId = '' } = useParams();
  const { pathname } = useLocation();
  const activeTab = pathname.split(`/admin/e/${eventId}`)[1]?.split('/')[1] ?? '';
  const load = useCallback(() => getEvent(eventId), [eventId]);
  const event = useResource(load);
  const { setData } = event;
  const replaceEvent = useCallback((next: EventRow) => setData(() => next), [setData]);

  if (event.data === null) {
    return (
      <main className="admin-page">
        {event.error ? (
          <div className="notice notice--error" role="alert">
            <p>Couldn’t open this event. {event.error}</p>
            <Link to="/admin">Back to all events</Link>
          </div>
        ) : (
          <Skeleton label="Loading event…" shape="page" />
        )}
      </main>
    );
  }

  const current = event.data;
  const context: EventContext = { event: current, replaceEvent };

  return (
    <main className="event-layout">
      <header className="event-layout__head">
        <Link className="back-link" to="/admin">
          <ArrowLeft size={16} aria-hidden="true" />
          All events
        </Link>
        <div className="event-layout__title">
          <h1>{current.name}</h1>
          <p className="muted">
            {formatEventDate(current.startsAt, current.timezone)}
            {current.venue ? ` · ${current.venue}` : ''} <StatusTag status={current.status} /> <LiveConnections />
          </p>
        </div>
        <div className="event-layout__actions">
          <a className="btn btn--small" href={`/e/${current.slug}`} target="_blank" rel="noreferrer">
            <UserCheck size={16} aria-hidden="true" />
            Check in guests
          </a>
          <a className="btn btn--small" href={`/admin/e/${current.id}/report`} target="_blank" rel="noreferrer">
            <FileText size={16} aria-hidden="true" />
            Report
          </a>
          <a className="btn btn--small" href={`/admin/e/${current.id}/qr`} target="_blank" rel="noreferrer">
            <Printer size={16} aria-hidden="true" />
            Entrance sign
          </a>
          <SoundControl eventId={current.id} />
          <MainScreenLink className="btn btn--small btn--primary" eventId={current.id}>
            <Monitor size={16} aria-hidden="true" />
            Show main screen
          </MainScreenLink>
        </div>
      </header>
      <SectionBar activeTab={activeTab} />
      <div className="event-layout__body">
        <div key={activeTab} className="scene-enter">
          <Outlet context={context} />
        </div>
      </div>
    </main>
  );
}
