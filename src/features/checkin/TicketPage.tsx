import { useCallback, useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { getPublicTicket } from '../../api/public';
import { QrImage } from '../../components/QrImage';
import { useResource } from '../../hooks/useResource';
import { ticketUrl } from '../../lib/tickets';
import { formatClock } from '../../lib/time';
import { PublicMessage, PublicShell } from './PublicShell';
import { rememberTicket } from './rememberedTicket';
import { usePublicEvent } from './usePublicEvent';

export function TicketPage() {
  const { slug = '', token = '' } = useParams();
  const event = usePublicEvent(slug);
  const load = useCallback(() => getPublicTicket(slug, token), [slug, token]);
  const ticket = useResource(load);
  const validToken = ticket.data?.ticketToken ?? null;

  // Opening the ticket link once is what lets the venue QR check this guest in without typing.
  useEffect(() => {
    if (validToken) rememberTicket(slug, validToken);
  }, [slug, validToken]);

  if (event.status === 'loading' || ticket.status === 'loading') return <PublicMessage title="Loading your ticket…" />;
  if (event.error || ticket.error) {
    return (
      <PublicMessage title="Couldn’t load your ticket">
        <p>{event.error ?? ticket.error}</p>
      </PublicMessage>
    );
  }
  if (!event.data || !ticket.data) {
    return (
      <PublicMessage title="Ticket not found">
        <p>This ticket link isn’t valid. Ask the organiser to send it again.</p>
      </PublicMessage>
    );
  }

  return (
    <PublicShell event={event.data}>
      <section className="public__panel ticket-card">
        <p className="ev-muted">Ticket for</p>
        <h2>{ticket.data.fullName}</h2>
        {ticket.data.groupLabel ? <p>{ticket.data.groupLabel}</p> : null}
        <div className="ticket-card__qr">
          <QrImage
            value={ticketUrl(window.location.origin, slug, ticket.data.ticketToken)}
            size={240}
            label={`Ticket QR code for ${ticket.data.fullName}`}
          />
        </div>
        <p>
          {ticket.data.checkedInAt
            ? `Checked in at ${formatClock(ticket.data.checkedInAt, event.data.timezone)}.`
            : 'At the entrance, scan the event QR code with this phone to check in. Or show this code to the staff.'}
        </p>
        {ticket.data.checkedInAt ? (
          <Link className="ev-btn" to={`/e/${slug}/me`}>
            Polls and activities
          </Link>
        ) : null}
      </section>
    </PublicShell>
  );
}
