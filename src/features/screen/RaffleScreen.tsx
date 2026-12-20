import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { listDraws } from '../../api/draws';
import { getEvent } from '../../api/events';
import { listGuests } from '../../api/guests';
import { listPrizes } from '../../api/prizes';
import { quizTopIds } from '../../api/quiz';
import { getScreenPrize } from '../../api/screen';
import { EventThemeScope } from '../../components/EventThemeScope';
import { useResource } from '../../hooks/useResource';
import { useWallPing } from '../../hooks/useWallPing';
import { ANIMATION_IDS, isAnimationId } from '../../lib/raffle/animationChoice';
import { eligibleGuestIds, prizeRemaining } from '../../lib/raffle/eligibility';
import { pendingReveals, seededDecoys } from '../../lib/raffle/screenReveal';
import { RevealPlayer } from '../raffle/RevealPlayer';
import { WinnerCard } from '../raffle/WinnerCard';
import './RaffleScreen.css';

const PINGS = ['raffle', 'wall_mode', 'check_in'];
/** Pings can be missed (a sleeping laptop, a dropped connection); catch up regularly. */
const RESYNC_MS = 10_000;
const DECOYS = 30;

/** Past this many characters a prize name is set smaller before the draw, so it stays on two lines. */
const LONG_PRIZE = 16;

/**
 * The raffle on the main screen. It only displays: the host picks the prize and draws from
 * the Prizes tab, and every draw made while this screen is open plays here in turn. It runs
 * from when the screen opens, hidden until the raffle is on screen, so no draw is missed.
 */
export function RaffleScreen({ eventId, slug, onScreen }: { eventId: string; slug: string; onScreen: boolean }) {
  // What was already drawn when the screen opened: shown as past winners, never replayed.
  const baseline = useRef<Set<string> | null>(null);
  const load = useCallback(async () => {
    const [event, prizes, draws, guests, screen] = await Promise.all([
      getEvent(eventId),
      listPrizes(eventId),
      listDraws(eventId),
      listGuests(eventId),
      getScreenPrize(eventId),
    ]);
    const quizLimits = new Map<string, Set<string>>(
      await Promise.all(
        prizes.flatMap((prize) =>
          prize.quizId && prize.quizTop
            ? [quizTopIds(prize.quizId, prize.quizTop).then((ids): [string, Set<string>] => [prize.id, ids])]
            : [],
        ),
      ),
    );
    baseline.current ??= new Set(draws.map((row) => row.id));
    return {
      event,
      prizes,
      draws,
      guests,
      quizLimits,
      baseline: baseline.current,
      screenPrizeId: screen.kind === 'ok' ? screen.prizeId : null,
    };
  }, [eventId]);
  const data = useResource(load);
  const { reload } = data;
  const [played, setPlayed] = useState<Set<string>>(() => new Set());

  useWallPing(slug, PINGS, () => void reload());
  useEffect(() => {
    const timer = setInterval(() => void reload(), RESYNC_MS);
    return () => clearInterval(timer);
  }, [reload]);

  const checkedInNames = useMemo(
    () => (data.data?.guests ?? []).filter((guest) => guest.checkedInAt !== null).map((guest) => guest.fullName),
    [data.data],
  );

  if (!onScreen) return null;
  if (!data.data) {
    return (
      <main className="stage-loading">
        <p>{data.error ? `Couldn’t load the raffle. ${data.error}` : 'Loading the raffle…'}</p>
      </main>
    );
  }

  const { event, prizes, draws, guests, quizLimits } = data.data;
  const queue = pendingReveals(draws, data.data.baseline, played);
  const revealing = queue[0] ?? null;

  const onScreenIndex = Math.max(
    0,
    prizes.findIndex((prize) => prize.id === data.data?.screenPrizeId),
  );
  const prize = revealing
    ? (prizes.find((row) => row.id === revealing.prizeId) ?? null)
    : (prizes[onScreenIndex] ?? null);
  const prizeNumber = prize ? prizes.indexOf(prize) + 1 : 0;
  const remaining = prize ? prizeRemaining(prize.quantity, prize.id, draws) : 0;
  const checkedIn = guests
    .filter((guest) => guest.checkedInAt !== null)
    .map((guest) => ({ id: guest.id, groupLabel: guest.groupLabel }));
  const eligible = prize
    ? eligibleGuestIds(checkedIn, draws, {
        excludePreviousWinners: event.excludePreviousWinners,
        groupLabel: prize.groupLabel,
        prizeId: prize.id,
        onlyIds: quizLimits.get(prize.id) ?? null,
      }).length
    : 0;
  // A winner still waiting for its reveal stays off the list until the animation ends.
  const waiting = new Set(queue.map((row) => row.id));
  const prizeWinners = prize ? draws.filter((row) => row.prizeId === prize.id && !waiting.has(row.id)) : [];
  const latest = prizeWinners.at(-1) ?? null;

  function finishReveal(drawId: string) {
    setPlayed((current) => new Set(current).add(drawId));
  }

  return (
    <EventThemeScope theme={event.theme} className="stage event-stage scene-enter scene-enter--room">
      {prizes.length === 0 || !prize ? (
        <main className="stage__main">
          <h1 className="stage__prize">The raffle is coming up</h1>
        </main>
      ) : (
        <main
          className={
            revealing ? 'stage__main stage__main--hush' : latest ? 'stage__main' : 'stage__main stage__main--waiting'
          }
        >
          <aside className="stage__spine">
            <div className="stage__prize-text">
              <p className="stage__eyebrow">
                Prize {prizeNumber} of {prizes.length}
              </p>
              <h1 className={prize.name.length > LONG_PRIZE ? 'stage__prize stage__prize--long' : 'stage__prize'}>
                {prize.name}
              </h1>
            </div>
            <p className="stage__meta">
              <span>
                {remaining} of {prize.quantity} left
              </span>
              <span>
                {eligible} {eligible === 1 ? 'person' : 'people'} in the draw
              </span>
              {prize.groupLabel ? <span>{prize.groupLabel} only</span> : null}
              {prize.quizId && prize.quizTop ? <span>Top {prize.quizTop} quiz players only</span> : null}
              {latest || revealing ? null : (
                <span className="stage__status">{remaining === 0 ? 'All given out' : 'The draw is about to start'}</span>
              )}
            </p>
            {prizeWinners.length > 0 && !revealing ? (
              <section className="stage__winners" aria-label="Winners of this prize">
                <h2>Winners</h2>
                <ol>
                  {prizeWinners.map((row) => (
                    <li key={row.id} className={`stage__winner stage__winner--${row.status}`}>
                      {row.guestName}
                      {row.status === 'claimed' ? ' · claimed' : row.status === 'forfeited' ? ' · no-show' : ''}
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
          </aside>

          {revealing || latest ? (
            <div className="stage__center">
              {revealing ? (
                <RevealPlayer
                  key={revealing.id}
                  animation={isAnimationId(revealing.animation) ? revealing.animation : ANIMATION_IDS[0]}
                  winner={revealing.guestName}
                  names={seededDecoys(checkedInNames, revealing.guestName, revealing.id, DECOYS)}
                  announce={{ eyebrow: 'Now drawing', title: prize.name }}
                  onDone={() => finishReveal(revealing.id)}
                />
              ) : latest ? (
                <WinnerCard
                  key={latest.id}
                  name={latest.guestName}
                  groupLabel={latest.guestGroup}
                  prizeName={prize.name}
                  status={latest.status}
                  celebrate={played.has(latest.id)}
                />
              ) : null}
            </div>
          ) : null}
        </main>
      )}
    </EventThemeScope>
  );
}
