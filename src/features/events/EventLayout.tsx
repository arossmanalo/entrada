import { useCallback } from 'react';
import { Link, NavLink, Outlet, useParams } from 'react-router';
import { ArrowLeft, ExternalLink, FileText, Printer, Presentation, QrCode } from 'lucide-react';
import { getEvent } from '../../api/events';
import type { EventRow } from '../../api/types';
import { useResource } from '../../hooks/useResource';
import { formatEventDate } from '../../lib/time';
import type { EventContext } from './eventContext';
import { StatusTag } from './StatusTag';
import './EventLayout.css';

/** In the order an organiser needs them: set-up, on the day, afterwards. */
const TABS: { to: string; label: string; end?: boolean; startsGroup?: boolean }[] = [
  { to: '', label: 'Details', end: true },
  { to: 'theme', label: 'Theme' },
  { to: 'guests', label: 'Guests' },
  { to: 'seating', label: 'Seating' },
  { to: 'prizes', label: 'Prizes' },
  { to: 'scanner', label: 'Door scanner', startsGroup: true },
  { to: 'polls', label: 'Polls' },
  { to: 'questions', label: 'Q&A' },
  { to: 'quiz', label: 'Quiz' },
  { to: 'awards', label: 'Awards' },
  { to: 'bingo', label: 'Bingo' },
  { to: 'tools', label: 'Host tools' },
  { to: 'photos', label: 'Photos' },
  { to: 'survey', label: 'Survey', startsGroup: true },
  { to: 'dashboard', label: 'Dashboard' },
  { to: 'export', label: 'Export' },
];

export function EventLayout() {
  const { eventId = '' } = useParams();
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
          <p className="muted">Loading event…</p>
        )}
      </main>
    );
  }

  const current = event.data;
  const context: EventContext = { event: current, replaceEvent };

  return (
    <main className="admin-page event-layout">
      <Link className="btn btn--quiet btn--small back-link" to="/admin">
        <ArrowLeft size={16} aria-hidden="true" />
        All events
      </Link>
      <header className="event-layout__head">
        <div className="event-layout__title">
          <h1>{current.name}</h1>
          <p className="muted">
            {formatEventDate(current.startsAt, current.timezone)}
            {current.venue ? ` · ${current.venue}` : ''} <StatusTag status={current.status} />
          </p>
        </div>
        <div className="event-layout__actions">
          <a className="btn btn--small" href={`/e/${current.slug}`} target="_blank" rel="noreferrer">
            <QrCode size={16} aria-hidden="true" />
            Check-in page
          </a>
          <a className="btn btn--small" href={`/admin/e/${current.id}/report`} target="_blank" rel="noreferrer">
            <FileText size={16} aria-hidden="true" />
            Event report
          </a>
          <a className="btn btn--small" href={`/admin/e/${current.id}/qr`} target="_blank" rel="noreferrer">
            <Printer size={16} aria-hidden="true" />
            Event QR sign
          </a>
          <a className="btn btn--small" href={`/e/${current.slug}/wall`} target="_blank" rel="noreferrer">
            <ExternalLink size={16} aria-hidden="true" />
            Welcome wall
          </a>
          <a className="btn btn--small btn--primary" href={`/admin/e/${current.id}/stage`} target="_blank" rel="noreferrer">
            <Presentation size={16} aria-hidden="true" />
            Raffle stage
          </a>
        </div>
      </header>
      <nav className="event-tabs" aria-label="Event sections">
        {TABS.map((tab) => (
          <NavLink
            key={tab.label}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `event-tabs__tab${isActive ? ' event-tabs__tab--on' : ''}${tab.startsGroup ? ' event-tabs__tab--group' : ''}`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Outlet context={context} />
    </main>
  );
}
