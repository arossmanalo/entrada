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

type NavTab = { to: string; label: string; end?: boolean };

/** Grouped by what each section is for. */
const NAV_GROUPS: { label: string; tabs: NavTab[] }[] = [
  {
    label: 'Set up',
    tabs: [
      { to: '', label: 'Details', end: true },
      { to: 'theme', label: 'Theme' },
    ],
  },
  {
    label: 'Guests',
    tabs: [
      { to: 'guests', label: 'Guest list' },
      { to: 'scanner', label: 'Door scanner' },
      { to: 'seating', label: 'Seating' },
    ],
  },
  {
    label: 'Activities',
    tabs: [
      { to: 'prizes', label: 'Raffle prizes' },
      { to: 'polls', label: 'Polls' },
      { to: 'questions', label: 'Q&A' },
      { to: 'quiz', label: 'Quiz' },
      { to: 'awards', label: 'Awards' },
      { to: 'bingo', label: 'Bingo' },
      { to: 'photos', label: 'Photos' },
      { to: 'tools', label: 'Host tools' },
    ],
  },
  {
    label: 'Results',
    tabs: [
      { to: 'dashboard', label: 'Dashboard' },
      { to: 'survey', label: 'Survey' },
      { to: 'export', label: 'Export' },
    ],
  },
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
      <nav className="event-nav" aria-label="Event sections">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="event-nav__group">
            <p className="event-nav__label">{group.label}</p>
            {group.tabs.map((tab) => (
              <NavLink
                key={tab.label}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) => `event-nav__tab${isActive ? ' event-nav__tab--on' : ''}`}
              >
                {tab.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <Outlet context={context} />
    </main>
  );
}
