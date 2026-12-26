import { useCallback } from 'react';
import { Link } from 'react-router';
import { ArrowRight, ChartPie, ExternalLink, Gift, Monitor, UserCheck, Users } from 'lucide-react';
import { listDraws } from '../../api/draws';
import { listGuests } from '../../api/guests';
import { listPrizes } from '../../api/prizes';
import { loadScreenData } from '../../api/screen';
import { RollingNumber } from '../../components/RollingNumber';
import { Skeleton } from '../../components/Skeleton';
import { useResource } from '../../hooks/useResource';
import { useWallPing } from '../../hooks/useWallPing';
import { buildScreenGroups, isOnScreen } from '../../lib/screenChoices';
import { ScreenPreview } from '../screen/ScreenPreview';
import { MainScreenLink } from '../screen/MainScreenLink';
import { useEventContext } from './eventContext';
import './OverviewTab.css';

const SCREEN_PINGS = ['wall_mode', 'poll', 'quiz', 'trivia', 'bingo', 'teams', 'photos', 'qna', 'raffle'];
const CHECK_IN_PINGS = ['check_in'];
const RAFFLE_PINGS = ['raffle'];

function plural(count: number, one: string, many: string) {
  return count === 1 ? one : many;
}

/** A tile's figure while it loads, or the reason it couldn't. */
function Pending({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  if (!error) return <Skeleton label="Loading…" />;
  return (
    <p className="overview__error" role="alert">
      Couldn’t load this. {error}{' '}
      <button className="btn btn--small" type="button" onClick={onRetry}>
        Try again
      </button>
    </p>
  );
}

function ScreenTile() {
  const { event } = useEventContext();
  const load = useCallback(() => loadScreenData(event.id), [event.id]);
  const screen = useResource(load);
  const { reload } = screen;
  useWallPing(event.slug, SCREEN_PINGS, () => void reload());

  let showing: string | null = null;
  if (screen.data) {
    const now = screen.data.now;
    const firstPrizeId = screen.data.prizes[0]?.id ?? null;
    const items = buildScreenGroups(screen.data).flatMap((group) => group.items);
    showing = items.find((item) => isOnScreen(item.target, now, firstPrizeId))?.label ?? 'Arrivals';
  }

  return (
    <section className="overview__tile overview__tile--screen" aria-labelledby="overview-screen">
      <ScreenPreview eventId={event.id} />
      <h2 id="overview-screen" className="overview__name">
        <Monitor size={18} aria-hidden="true" />
        Main screen
      </h2>
      {showing !== null ? (
        <p className="overview__showing">
          <span className="overview__live">On screen now</span>
          <span key={showing} className="overview__showing-text scene-enter">
            {showing}
          </span>
        </p>
      ) : (
        <Pending error={screen.error} onRetry={() => void reload()} />
      )}
      <div className="overview__actions">
        <Link className="btn btn--primary" to="main-screen">
          Run the evening
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <MainScreenLink className="overview__link" eventId={event.id}>
          Open the main screen
          <ExternalLink size={14} aria-hidden="true" />
        </MainScreenLink>
      </div>
    </section>
  );
}

function GuestsTile() {
  const { event } = useEventContext();
  const load = useCallback(() => listGuests(event.id), [event.id]);
  const guests = useResource(load);
  const { reload } = guests;
  useWallPing(event.slug, CHECK_IN_PINGS, () => void reload());

  const total = guests.data?.length ?? 0;
  const arrived = guests.data?.filter((guest) => guest.checkedInAt !== null).length ?? 0;

  return (
    <section className="overview__tile overview__tile--guests" aria-labelledby="overview-guests">
      <h2 id="overview-guests" className="overview__name">
        <Users size={18} aria-hidden="true" />
        Guests
      </h2>
      {guests.data ? (
        total > 0 ? (
          <>
            <p className="overview__figure">
              <RollingNumber className="overview__number" value={arrived} />
              <span className="overview__unit">
                of {total} {plural(total, 'guest', 'guests')} checked in
              </span>
            </p>
            <div
              className="overview__meter"
              role="meter"
              aria-label="Share of guests checked in"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={arrived}
            >
              <span style={{ transform: `scaleX(${arrived / total})` }} />
            </div>
          </>
        ) : (
          <p className="muted">No guests yet. Import a list or let guests check themselves in.</p>
        )
      ) : (
        <Pending error={guests.error} onRetry={() => void reload()} />
      )}
      <div className="overview__actions">
        <a className="btn" href={`/e/${event.slug}`} target="_blank" rel="noreferrer">
          <UserCheck size={16} aria-hidden="true" />
          Check in guests
        </a>
        <Link className="overview__link" to="guests">
          Guest list
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

function RaffleTile() {
  const { event } = useEventContext();
  const load = useCallback(
    () => Promise.all([listPrizes(event.id), listDraws(event.id)]).then(([prizes, draws]) => ({ prizes, draws })),
    [event.id],
  );
  const raffle = useResource(load);
  const { reload } = raffle;
  useWallPing(event.slug, RAFFLE_PINGS, () => void reload());

  const prizeCount = raffle.data?.prizes.reduce((sum, prize) => sum + prize.quantity, 0) ?? 0;
  const drawn = raffle.data?.draws.filter((draw) => draw.status !== 'forfeited').length ?? 0;
  const latest = raffle.data?.draws.find((draw) => draw.status !== 'forfeited') ?? null;

  return (
    <section className="overview__tile overview__tile--raffle" aria-labelledby="overview-raffle">
      <h2 id="overview-raffle" className="overview__name">
        <Gift size={18} aria-hidden="true" />
        Raffle
      </h2>
      {raffle.data ? (
        prizeCount > 0 ? (
          <>
            <p className="overview__figure">
              <RollingNumber className="overview__number overview__number--small" value={drawn} />
              <span className="overview__unit">
                of {prizeCount} {plural(prizeCount, 'prize', 'prizes')} drawn
              </span>
            </p>
            {latest ? <p className="muted">Latest winner: {latest.guestName}</p> : null}
          </>
        ) : (
          <p className="muted">No prizes yet. Add what you’re giving away.</p>
        )
      ) : (
        <Pending error={raffle.error} onRetry={() => void reload()} />
      )}
      <div className="overview__actions">
        <Link className="overview__link" to="prizes">
          {prizeCount > 0 ? 'Prizes and draws' : 'Add prizes'}
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

function ResultsTile() {
  const { event } = useEventContext();
  return (
    <section className="overview__tile overview__tile--results" aria-labelledby="overview-results">
      <h2 id="overview-results" className="overview__name">
        <ChartPie size={18} aria-hidden="true" />
        Results
      </h2>
      <p className="muted">Arrivals over time, groups, votes and the survey, ready to export.</p>
      <div className="overview__actions">
        <Link className="overview__link" to="dashboard">
          Dashboard
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
        <a className="overview__link" href={`/admin/e/${event.id}/report`} target="_blank" rel="noreferrer">
          Report
          <ExternalLink size={14} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}

/** The event's home: one tile per part of the evening, each with its live figure and next step. */
export function OverviewTab() {
  return (
    <div className="overview">
      <ScreenTile />
      <GuestsTile />
      <RaffleTile />
      <ResultsTile />
    </div>
  );
}
