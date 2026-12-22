import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { listDraws } from '../../api/draws';
import { getEvent } from '../../api/events';
import { listGuests } from '../../api/guests';
import { listPrizes } from '../../api/prizes';
import { quizTopIds } from '../../api/quiz';
import { getScreenPrize } from '../../api/screen';
import { useResource } from '../../hooks/useResource';
import { useWallPing } from '../../hooks/useWallPing';
import { ANIMATION_IDS, isAnimationId } from '../../lib/raffle/animationChoice';
import { eligibleGuestIds, prizeRemaining } from '../../lib/raffle/eligibility';
import { drawOnStage, pendingReveals, seededDecoys, type LandedDraw } from '../../lib/raffle/screenReveal';
import { loadDraws } from '../raffle/animations/DrawStage';
import { RevealPlayer } from '../raffle/RevealPlayer';
import { WinnerCard } from '../raffle/WinnerCard';
import { SceneSwitch } from '../stage/SceneSwitch';
import { StageName } from '../stage/StageName';
import './RaffleScreen.css';

const PINGS = ['raffle', 'wall_mode', 'check_in'];
/** Pings can be missed (a sleeping laptop, a dropped connection); catch up regularly. */
const RESYNC_MS = 10_000;
const DECOYS = 30;
/** With another draw waiting, a winner still keeps the stage this long. */
const WINNER_MS = 6000;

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
  const [landed, setLanded] = useState<LandedDraw | null>(null);
  useEffect(() => {
    if (!landed || landed.seen) return;
    const timer = setTimeout(() => setLanded({ ...landed, seen: true }), WINNER_MS);
    return () => clearTimeout(timer);
  }, [landed]);

  useWallPing(slug, PINGS, () => void reload());
  useEffect(() => {
    const timer = setInterval(() => void reload(), RESYNC_MS);
    return () => clearInterval(timer);
  }, [reload]);

  // Fetched ahead of time, so a weak connection can't hold up the first draw.
  useEffect(() => {
    loadDraws().catch((error: unknown) => {
      console.error('The 3D draws did not load; plain ones will play instead.', error);
    });
  }, []);

  const checkedInNames = useMemo(
    () => (data.data?.guests ?? []).filter((guest) => guest.checkedInAt !== null).map((guest) => guest.fullName),
    [data.data],
  );

  // Each picture has a name, so moving from one to the next plays as a change of scene.
  const scene = (key: string, node: ReactNode) => <SceneSwitch sceneKey={key}>{node}</SceneSwitch>;

  if (!onScreen) {
    // Off the stage, a landed draw is over: coming back shows its winner, not the draw again.
    if (landed) setLanded(null);
    return scene('off', null);
  }
  if (!data.data) {
    return scene(
      'loading',
      <main className="scene scene--centre">
        <p className="scene__note">{data.error ? `Couldn’t load the raffle. ${data.error}` : 'Loading the raffle…'}</p>
      </main>,
    );
  }

  const { event, prizes, draws, guests, quizLimits } = data.data;
  const queue = pendingReveals(draws, data.data.baseline, played);
  const onScreenIndex = Math.max(
    0,
    prizes.findIndex((prize) => prize.id === data.data?.screenPrizeId),
  );
  const act = drawOnStage(draws, queue, landed, prizes[onScreenIndex]?.id ?? null);
  // Once something else has the stage, a landed draw may not return: it would play again.
  if (landed && act?.id !== landed.id) setLanded(null);
  const prizeIndex = act ? prizes.findIndex((row) => row.id === act.prizeId) : onScreenIndex;
  const prize = prizes[prizeIndex] ?? null;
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
  // A winner still waiting for its reveal stays off the list until the draw has landed.
  const waiting = new Set(queue.map((row) => row.id));
  const prizeWinners = prize ? draws.filter((row) => row.prizeId === prize.id && !waiting.has(row.id)) : [];
  const latest = prizeWinners.at(-1) ?? null;

  function finishReveal(drawId: string) {
    setPlayed((current) => new Set(current).add(drawId));
    setLanded({ id: drawId, seen: false });
  }

  if (!prize) {
    return scene(
      'soon',
      <main className="scene scene--centre">
        <h2 className="raffle__prize">
          <StageName text="The raffle is coming up" aspect={3.4} />
        </h2>
      </main>,
    );
  }

  const shown = act ?? latest;
  const earlier = prizeWinners.filter((row) => row.id !== shown?.id).reverse();
  const limits = [
    prize.groupLabel ? `${prize.groupLabel} only` : null,
    prize.quizId && prize.quizTop ? `top ${prize.quizTop} quiz players only` : null,
  ].filter((limit): limit is string => limit !== null);

  const foot = (
    <p className="scene__foot raffle__foot">
      <span>
        Prize {prizeIndex + 1} of {prizes.length}, {remaining} of {prize.quantity} left
      </span>
      {earlier.length > 0 ? (
        <span className="raffle__earlier">
          Also drawn:{' '}
          {earlier.map((row, index) => (
            <span key={row.id}>
              {index > 0 ? ', ' : ''}
              <span className={row.status === 'forfeited' ? 'raffle__no-show' : undefined}>{row.guestName}</span>
            </span>
          ))}
        </span>
      ) : null}
      <span className="raffle__pool">
        {eligible} {eligible === 1 ? 'person' : 'people'} in the draw{limits.length > 0 ? `, ${limits.join(', ')}` : ''}
      </span>
    </p>
  );

  // While a draw plays, everything else is off the stage. It stays on as its own result.
  if (act) {
    return scene(
      `draw:${act.id}`,
      <main className="scene scene--wide">
        <RevealPlayer
          key={act.id}
          animation={isAnimationId(act.animation) ? act.animation : ANIMATION_IDS[0]}
          winner={act.guestName}
          groupLabel={act.guestGroup}
          names={seededDecoys(checkedInNames, act.guestName, act.id, DECOYS)}
          prizeName={prize.name}
          seconds={prize.drawSeconds}
          announce
          claimed={act.status === 'claimed'}
          onDone={() => finishReveal(act.id)}
        />
        {played.has(act.id) ? foot : null}
      </main>,
    );
  }

  return scene(
    `${prize.id}:${latest?.id ?? 'waiting'}`,
    <main className="scene scene--wide">
      <div className="raffle__centre">
        {latest ? (
          <WinnerCard
            key={latest.id}
            name={latest.guestName}
            groupLabel={latest.guestGroup}
            prizeName={prize.name}
            status={latest.status}
            celebrate={false}
          />
        ) : (
          <>
            <h2 className="raffle__prize">
              <StageName text={prize.name} aspect={3.4} />
            </h2>
            <p className="raffle__status">{remaining === 0 ? 'All given out' : 'The draw is about to start'}</p>
          </>
        )}
      </div>
      {foot}
    </main>,
  );
}
