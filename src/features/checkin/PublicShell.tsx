import type { ReactNode } from 'react';
import { assetUrl } from '../../api/storage';
import type { PublicEvent } from '../../api/types';
import { EventThemeScope } from '../../components/EventThemeScope';
import { DEFAULT_THEME } from '../../lib/theme/eventTheme';
import { formatEventDate } from '../../lib/time';
import './PublicShell.css';

/** Themed page frame for guests: banner, logo, event name, then the page content. */
export function PublicShell({ event, children }: { event: PublicEvent; children: ReactNode }) {
  const banner = assetUrl(event.bannerPath);
  const logo = assetUrl(event.logoPath);
  return (
    <EventThemeScope theme={event.theme} className="public event-stage">
      {banner ? <img className="public__banner" src={banner} alt="" /> : null}
      <main className="public__main">
        <header className="public__head">
          {logo ? <img className="public__logo" src={logo} alt="" /> : null}
          <h1 className="public__title">{event.name}</h1>
          {/* Guests see what's set; a missing date or venue is the host's to-do, not their news. */}
          {event.startsAt || event.venue ? (
            <p className="ev-muted">
              {[event.startsAt ? formatEventDate(event.startsAt, event.timezone) : null, event.venue]
                .filter(Boolean)
                .join(' · ')}
            </p>
          ) : null}
        </header>
        {children}
      </main>
    </EventThemeScope>
  );
}

/** Loading / missing states before we know the event's theme. */
export function PublicMessage({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <EventThemeScope theme={DEFAULT_THEME} className="public event-stage">
      <main className="public__main">
        <h1 className="public__title">{title}</h1>
        {children}
      </main>
    </EventThemeScope>
  );
}
