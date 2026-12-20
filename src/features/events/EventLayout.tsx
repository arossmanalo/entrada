import { useCallback, useState } from 'react';
import { Link, Outlet, useLocation, useParams } from 'react-router';
import { ArrowLeft, FileText, Monitor, Printer, UserCheck } from 'lucide-react';
import { getEvent, listEvents } from '../../api/events';
import type { EventRow } from '../../api/types';
import { Guilloche } from '../../components/Guilloche';
import { useResource } from '../../hooks/useResource';
import { eventSerials } from '../../lib/eventSerial';
import { formatEventDate } from '../../lib/time';
import type { EventContext } from './eventContext';
import { EventNav } from './EventNav';
import { zoneOf } from './eventSections';
import { readSidebarCollapsed, saveSidebarCollapsed } from './sidebarPreference';
import { StatusTag } from './StatusTag';
import './EventLayout.css';

export function EventLayout() {
  const { eventId = '' } = useParams();
  const { pathname } = useLocation();
  const activeTab = pathname.split(`/admin/e/${eventId}`)[1]?.split('/')[1] ?? '';
  const zone = zoneOf(activeTab);
  const load = useCallback(() => getEvent(eventId), [eventId]);
  const event = useResource(load);
  const { setData } = event;
  const replaceEvent = useCallback((next: EventRow) => setData(() => next), [setData]);
  const [collapsed, setCollapsed] = useState(readSidebarCollapsed);
  // The same serial the events list shows, for the rail's heading.
  const loadAll = useCallback(() => listEvents(), []);
  const allEvents = useResource(loadAll);
  const serial = allEvents.data ? eventSerials(allEvents.data).get(eventId) : undefined;

  function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    saveSidebarCollapsed(next);
  }

  if (event.data === null) {
    return (
      <main className="admin-page">
        {event.error ? (
          <div className="notice notice--error" role="alert">
            <p>Couldn’t open this event. {event.error}</p>
            <Link to="/admin">Back to all events</Link>
          </div>
        ) : (
          <p className="muted">Loading event…</p>
        )}
      </main>
    );
  }

  const current = event.data;
  const context: EventContext = { event: current, replaceEvent };

  return (
    <main className={`event-layout${collapsed ? ' event-layout--collapsed' : ''}`} data-zone={zone}>
      <header className="event-layout__head">
        <Guilloche className="event-layout__rosette" />
        <Link className="back-link" to="/admin">
          <ArrowLeft size={16} aria-hidden="true" />
          All events
        </Link>
        <div className="event-layout__title">
          <h1>{current.name}</h1>
          <p className="muted">
            {formatEventDate(current.startsAt, current.timezone)}
            {current.venue ? ` · ${current.venue}` : ''} <StatusTag status={current.status} />
          </p>
        </div>
        <div className="event-layout__actions">
          <a className="btn btn--small" href={`/e/${current.slug}`} target="_blank" rel="noreferrer">
            <UserCheck size={16} aria-hidden="true" />
            Host check-in
          </a>
          <a className="btn btn--small" href={`/admin/e/${current.id}/report`} target="_blank" rel="noreferrer">
            <FileText size={16} aria-hidden="true" />
            Event report
          </a>
          <a className="btn btn--small" href={`/admin/e/${current.id}/qr`} target="_blank" rel="noreferrer">
            <Printer size={16} aria-hidden="true" />
            Sign-in page
          </a>
          <a className="btn btn--small btn--primary" href={`/admin/e/${current.id}/screen`} target="_blank" rel="noreferrer">
            <Monitor size={16} aria-hidden="true" />
            Main screen
          </a>
        </div>
      </header>
      <EventNav
        activeTab={activeTab}
        eventName={current.name}
        serial={serial}
        collapsed={collapsed}
        onToggleCollapsed={toggleSidebar}
      />
      <div className="event-layout__body">
        <div key={activeTab} className="scene-enter">
          <Outlet context={context} />
        </div>
      </div>
    </main>
  );
}
