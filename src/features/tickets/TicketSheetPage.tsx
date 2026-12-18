import { useCallback, useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { Printer } from 'lucide-react';
import { getEvent } from '../../api/events';
import { listGuests } from '../../api/guests';
import { assetUrl } from '../../api/storage';
import { EventThemeScope } from '../../components/EventThemeScope';
import { QrImage } from '../../components/QrImage';
import { useResource } from '../../hooks/useResource';
import { ticketUrl } from '../../lib/tickets';
import { formatEventDate } from '../../lib/time';
import './TicketSheetPage.css';

type Which = 'all' | 'not-in';

/** Printable sheet of personal QR tickets, eight per A4 page. */
export function TicketSheetPage() {
  const { eventId = '' } = useParams();
  const load = useCallback(async () => {
    const [event, guests] = await Promise.all([getEvent(eventId), listGuests(eventId)]);
    return { event, guests };
  }, [eventId]);
  const data = useResource(load);
  const [which, setWhich] = useState<Which>('all');

  const guests = useMemo(() => {
    const list = data.data?.guests ?? [];
    return which === 'all' ? list : list.filter((guest) => guest.checkedInAt === null);
  }, [data.data, which]);

  if (!data.data) {
    return (
      <main className="ticket-sheet__toolbar">
        {data.error ? <div className="notice notice--error">{data.error}</div> : <p>Loading tickets…</p>}
      </main>
    );
  }

  const { event } = data.data;
  const logo = assetUrl(event.logoPath);

  return (
    <>
      <div className="ticket-sheet__toolbar">
        <h1>Tickets for {event.name}</h1>
        <p className="muted">{guests.length} tickets. Each QR opens that guest’s ticket and is scanned at the door.</p>
        <div className="ticket-sheet__controls">
          <select className="select" value={which} onChange={(changeEvent) => setWhich(changeEvent.target.value === 'not-in' ? 'not-in' : 'all')}>
            <option value="all">Everyone on the list</option>
            <option value="not-in">Only guests not checked in</option>
          </select>
          <button className="btn btn--primary" type="button" onClick={() => window.print()} disabled={guests.length === 0}>
            <Printer size={18} aria-hidden="true" />
            Print
          </button>
        </div>
      </div>
      <EventThemeScope theme={event.theme} className="ticket-sheet">
        {guests.length === 0 ? <p className="ticket-sheet__empty">No guests to print. Add or import guests first.</p> : null}
        {guests.map((guest) => (
          <article key={guest.id} className="paper-ticket">
            <div className="paper-ticket__text">
              {logo ? <img src={logo} alt="" className="paper-ticket__logo" /> : null}
              <p className="paper-ticket__event">{event.name}</p>
              <p className="paper-ticket__date">{formatEventDate(event.startsAt, event.timezone)}</p>
              <p className="paper-ticket__name">{guest.fullName}</p>
              {guest.groupLabel ? <p className="paper-ticket__group">{guest.groupLabel}</p> : null}
            </div>
            <div className="paper-ticket__qr">
              <QrImage
                value={ticketUrl(window.location.origin, event.slug, guest.ticketToken)}
                size={128}
                label={`QR ticket for ${guest.fullName}`}
              />
            </div>
          </article>
        ))}
      </EventThemeScope>
    </>
  );
}
