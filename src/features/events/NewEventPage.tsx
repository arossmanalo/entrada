import { Link, useNavigate } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { createEvent } from '../../api/events';
import { DEFAULT_THEME } from '../../lib/theme/eventTheme';
import { browserTimeZone } from '../../lib/time';
import { EventForm, type EventDetails } from './EventForm';

export function NewEventPage() {
  const navigate = useNavigate();
  const initial: EventDetails = {
    name: '',
    slug: '',
    startsAt: null,
    venue: null,
    timezone: browserTimeZone(),
    status: 'draft',
    selfCheckinEnabled: true,
    excludePreviousWinners: true,
  };

  async function handleCreate(details: EventDetails) {
    const event = await createEvent({ ...details, theme: DEFAULT_THEME, logoPath: null, bannerPath: null });
    navigate(`/admin/e/${event.id}/theme`);
  }

  return (
    <main className="admin-page">
      <Link className="btn btn--quiet btn--small back-link" to="/admin">
        <ArrowLeft size={16} aria-hidden="true" />
        All events
      </Link>
      <div className="admin-page__head">
        <h1>New event</h1>
      </div>
      <EventForm initial={initial} isNew submitLabel="Create event" onSubmit={handleCreate} />
    </main>
  );
}
