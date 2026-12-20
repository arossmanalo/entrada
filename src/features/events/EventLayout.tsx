import { useCallback, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useParams } from 'react-router';
import {
  Armchair,
  ArrowLeft,
  ChartColumn,
  ClipboardList,
  Download,
  FileText,
  Gift,
  Grid3x3,
  Image,
  Info,
  LayoutDashboard,
  Lightbulb,
  MessageCircleQuestionMark,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  Palette,
  Printer,
  Trophy,
  UserCheck,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { getEvent, listEvents } from '../../api/events';
import type { EventRow } from '../../api/types';
import { Guilloche } from '../../components/Guilloche';
import { useResource } from '../../hooks/useResource';
import { eventSerials } from '../../lib/eventSerial';
import { formatEventDate } from '../../lib/time';
import type { EventContext } from './eventContext';
import { readSidebarCollapsed, saveSidebarCollapsed } from './sidebarPreference';
import { StatusTag } from './StatusTag';
import './EventLayout.css';

type NavTab = { to: string; label: string; icon: LucideIcon; end?: boolean };

/** Grouped by what each section is for. */
type Zone = 'setup' | 'guests' | 'activities' | 'results';

const NAV_GROUPS: { label: string; zone: Zone; tabs: NavTab[] }[] = [
  {
    label: 'Set up',
    zone: 'setup',
    tabs: [
      { to: '', label: 'Details', icon: Info, end: true },
      { to: 'theme', label: 'Theme', icon: Palette },
    ],
  },
  {
    label: 'Guests',
    zone: 'guests',
    tabs: [
      { to: 'guests', label: 'Guest list', icon: Users },
      { to: 'seating', label: 'Seating', icon: Armchair },
    ],
  },
  {
    label: 'Activities',
    zone: 'activities',
    tabs: [
      { to: 'main-screen', label: 'Main screen', icon: Monitor },
      { to: 'prizes', label: 'Raffle prizes', icon: Gift },
      { to: 'polls', label: 'Polls', icon: ChartColumn },
      { to: 'questions', label: 'Q&A', icon: MessageCircleQuestionMark },
      { to: 'quiz', label: 'Quiz', icon: Lightbulb },
      { to: 'awards', label: 'Awards', icon: Trophy },
      { to: 'bingo', label: 'Bingo', icon: Grid3x3 },
      { to: 'photos', label: 'Photos', icon: Image },
      { to: 'tools', label: 'Host tools', icon: Wrench },
    ],
  },
  {
    label: 'Results',
    zone: 'results',
    tabs: [
      { to: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: 'survey', label: 'Survey', icon: ClipboardList },
      { to: 'export', label: 'Export', icon: Download },
    ],
  },
];

/** The zone a tab path belongs to; the event's details page is the first zone. */
function zoneOf(tabPath: string): Zone {
  return NAV_GROUPS.find((group) => group.tabs.some((tab) => tab.to === tabPath))?.zone ?? 'setup';
}

export function EventLayout() {
  const { eventId = '' } = useParams();
  const { pathname } = useLocation();
  const zone = zoneOf(pathname.split(`/admin/e/${eventId}`)[1]?.split('/')[1] ?? '');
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
      <nav className="event-nav" aria-label="Event sections">
        <p className="event-nav__event">
          {serial ? <span className="event-nav__serial">No. {serial}</span> : null}
          <span className="event-nav__text">{current.name}</span>
        </p>
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="event-nav__group" data-zone={group.zone}>
            <p className="event-nav__label">{group.label}</p>
            {group.tabs.map((tab) => (
              <NavLink
                key={tab.label}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) => `event-nav__tab${isActive ? ' event-nav__tab--on' : ''}`}
                title={collapsed ? tab.label : undefined}
              >
                <tab.icon size={18} aria-hidden="true" />
                <span className="event-nav__text">{tab.label}</span>
              </NavLink>
            ))}
          </div>
        ))}
        <button
          type="button"
          className="event-nav__toggle"
          onClick={toggleSidebar}
          aria-expanded={!collapsed}
          title={collapsed ? 'Show section names' : 'Hide section names'}
        >
          {collapsed ? (
            <PanelLeftOpen size={18} aria-hidden="true" />
          ) : (
            <PanelLeftClose size={18} aria-hidden="true" />
          )}
          <span className="event-nav__text">{collapsed ? 'Expand sidebar' : 'Collapse sidebar'}</span>
        </button>
      </nav>
      <div className="event-layout__body">
        <Outlet context={context} />
      </div>
    </main>
  );
}
