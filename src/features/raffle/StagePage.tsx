import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, ChevronLeft, ChevronRight, Maximize, Volume2, VolumeX } from 'lucide-react';
import { drawWinner, forfeitDraw, listDraws, setDrawClaimed, type DrawResult } from '../../api/draws';
import { getEvent } from '../../api/events';
import { errorMessage } from '../../api/errors';
import { listGuests } from '../../api/guests';
import { listPrizes } from '../../api/prizes';
import { quizTopIds } from '../../api/quiz';
import type { DrawRow } from '../../api/types';
import { EventThemeScope } from '../../components/EventThemeScope';
import { useResource } from '../../hooks/useResource';
import {
  ANIMATION_IDS,
  decoyNames,
  resolveAnimation,
  SHUFFLE,
  type AnimationId,
} from '../../lib/raffle/animationChoice';
import { eligibleGuestIds, prizeRemaining } from '../../lib/raffle/eligibility';
import { ANIMATIONS } from './animations/registry';
import { RevealPlayer } from './RevealPlayer';
import { createStageSound, type StageSound } from './sound';
import { WinnerCard } from './WinnerCard';
import './StagePage.css';

type Phase =
  | { kind: 'idle' }
  | { kind: 'drawing' }
  | { kind: 'revealing'; result: DrawResult; animation: AnimationId; names: string[] }
  | { kind: 'revealed'; result: DrawResult };

const DECOYS = 30;
const CONFIRM_WINDOW_MS = 4000;

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA|BUTTON|A)$/.test(target.tagName);
}

export function StagePage() {
  const { eventId = '' } = useParams();
  const load = useCallback(async () => {
    const [event, prizes, draws, guests] = await Promise.all([
      getEvent(eventId),
      listPrizes(eventId),
      listDraws(eventId),
      listGuests(eventId),
    ]);
    // Prizes only a quiz's top players can win: who those players are, for the counter.
    const quizLimits = new Map<string, Set<string>>(
      await Promise.all(
        prizes.flatMap((prize) =>
          prize.quizId && prize.quizTop
            ? [quizTopIds(prize.quizId, prize.quizTop).then((ids): [string, Set<string>] => [prize.id, ids])]
            : [],
        ),
      ),
    );
    return { event, prizes, draws, guests, quizLimits };
  }, [eventId]);
  const data = useResource(load);
  const { setData } = data;

  const [prizeIndex, setPrizeIndex] = useState<number | null>(null);
  const [animationChoice, setAnimationChoice] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [error, setError] = useState<string | null>(null);
  const [confirmForfeit, setConfirmForfeit] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const sound = useRef<StageSound | null>(null);
  const lastAnimation = useRef<AnimationId | null>(null);

  const prizes = useMemo(() => data.data?.prizes ?? [], [data.data]);
  const draws = useMemo(() => data.data?.draws ?? [], [data.data]);
  const checkedIn = useMemo(
    () =>
      (data.data?.guests ?? [])
        .filter((guest) => guest.checkedInAt !== null)
        .map((guest) => ({ id: guest.id, groupLabel: guest.groupLabel })),
    [data.data],
  );

  // Until the host picks one, show the first prize that still has units left.
  const firstOpen = prizes.findIndex((prize) => prizeRemaining(prize.quantity, prize.id, draws) > 0);
  const currentIndex = prizeIndex ?? (firstOpen === -1 ? 0 : firstOpen);
  const prize = prizes[currentIndex] ?? null;
  const remaining = prize ? prizeRemaining(prize.quantity, prize.id, draws) : 0;
  const eligible = prize
    ? eligibleGuestIds(checkedIn, draws, {
        excludePreviousWinners: data.data?.event.excludePreviousWinners ?? true,
        groupLabel: prize.groupLabel,
        prizeId: prize.id,
        onlyIds: data.data?.quizLimits.get(prize.id) ?? null,
      }).length
    : 0;
  const prizeWinners = prize ? draws.filter((draw) => draw.prizeId === prize.id) : [];
  const choice = animationChoice ?? prize?.animation ?? SHUFFLE;

  const refreshDraws = useCallback(async () => {
    const fresh = await listDraws(eventId);
    setData((current) => ({ ...current, draws: fresh }));
  }, [eventId, setData]);

  useEffect(() => () => sound.current?.close(), []);

  const draw = useCallback(async () => {
    if (!prize || phase.kind === 'drawing' || phase.kind === 'revealing') return;
    setError(null);
    setConfirmForfeit(false);
    // No client-side quantity check: after a forfeit this render's count is stale, and the
    // database refuses an exhausted prize anyway.
    const animation = resolveAnimation(choice, lastAnimation.current, Math.random);
    lastAnimation.current = animation;
    setPhase({ kind: 'drawing' });
    try {
      const result = await drawWinner(prize.id, animation);
      setPhase({ kind: 'revealing', result, animation, names: decoyNames(result.sampleNames, result.fullName, DECOYS) });
      if (soundOn) sound.current?.startTicking();
      void refreshDraws().catch((refreshError: unknown) => setError(errorMessage(refreshError)));
    } catch (drawError: unknown) {
      setError(errorMessage(drawError));
      setPhase({ kind: 'idle' });
    }
  }, [prize, phase.kind, choice, soundOn, refreshDraws]);

  const finishReveal = useCallback(() => {
    if (phase.kind !== 'revealing') return;
    sound.current?.stopTicking();
    if (soundOn) sound.current?.fanfare();
    setPhase({ kind: 'revealed', result: phase.result });
  }, [phase, soundOn]);

  const forfeitAndRedraw = useCallback(async () => {
    if (phase.kind !== 'revealed') return;
    setConfirmForfeit(false);
    try {
      await forfeitDraw(phase.result.drawId);
    } catch (forfeitError: unknown) {
      setError(errorMessage(forfeitError));
      return;
    }
    await draw();
  }, [phase, draw]);

  const changePrize = useCallback(
    (delta: number) => {
      if (phase.kind === 'drawing' || phase.kind === 'revealing' || prizes.length === 0) return;
      setPrizeIndex((currentIndex + delta + prizes.length) % prizes.length);
      setAnimationChoice(null);
      setPhase({ kind: 'idle' });
      setError(null);
      setConfirmForfeit(false);
    },
    [phase.kind, prizes.length, currentIndex],
  );

  useEffect(() => {
    if (!confirmForfeit) return;
    const timer = setTimeout(() => setConfirmForfeit(false), CONFIRM_WINDOW_MS);
    return () => clearTimeout(timer);
  }, [confirmForfeit]);

  useEffect(() => {
    function onKey(keyEvent: KeyboardEvent) {
      if (keyEvent.repeat || keyEvent.ctrlKey || keyEvent.metaKey || keyEvent.altKey) return;
      const key = keyEvent.key;
      if ((key === ' ' || key === 'Enter') && !isTyping(keyEvent.target)) {
        keyEvent.preventDefault();
        if (phase.kind === 'revealing') finishReveal();
        else void draw();
      } else if (key === 'ArrowRight') {
        changePrize(1);
      } else if (key === 'ArrowLeft') {
        changePrize(-1);
      } else if ((key === 'f' || key === 'F') && phase.kind === 'revealed') {
        if (confirmForfeit) {
          void forfeitAndRedraw();
        } else {
          setConfirmForfeit(true);
        }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase.kind, draw, finishReveal, changePrize, confirmForfeit, forfeitAndRedraw]);

  function toggleSound() {
    if (!sound.current) sound.current = createStageSound();
    setSoundOn((on) => !on);
  }

  async function toggleClaimed(drawRow: DrawRow) {
    try {
      await setDrawClaimed(drawRow.id, drawRow.status !== 'claimed');
      await refreshDraws();
    } catch (claimError: unknown) {
      setError(errorMessage(claimError));
    }
  }

  if (!data.data) {
    return (
      <main className="stage-loading">
        {data.error ? (
          <div className="notice notice--error" role="alert">
            <p>Couldn’t load the raffle. {data.error}</p>
            <button className="btn btn--small" type="button" onClick={() => void data.reload()}>
              Try again
            </button>
          </div>
        ) : (
          <p>Loading the raffle…</p>
        )}
      </main>
    );
  }

  const { event } = data.data;
  const busy = phase.kind === 'drawing' || phase.kind === 'revealing';
  const revealedDraw = phase.kind === 'revealed' ? draws.find((row) => row.id === phase.result.drawId) : undefined;

  return (
    <EventThemeScope theme={event.theme} className="stage">
      <header className={`stage__controls${busy ? ' stage__controls--hidden' : ''}`}>
        <Link className="stage__control-link" to={`/admin/e/${event.id}/prizes`}>
          <ArrowLeft size={18} aria-hidden="true" />
          <span className="visually-hidden">Back to prizes</span>
        </Link>
        <label className="stage__select">
          <span className="visually-hidden">Animation</span>
          <select value={choice} onChange={(changeEvent) => setAnimationChoice(changeEvent.target.value)}>
            <option value={SHUFFLE}>Shuffle animations</option>
            {ANIMATION_IDS.map((id) => (
              <option key={id} value={id}>
                {ANIMATIONS[id].name}
              </option>
            ))}
          </select>
        </label>
        <button className="stage__icon" type="button" onClick={toggleSound} aria-pressed={soundOn}>
          {soundOn ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
          <span className="visually-hidden">{soundOn ? 'Turn sound off' : 'Turn sound on'}</span>
        </button>
        <button
          className="stage__icon"
          type="button"
          onClick={() =>
            // Some browsers refuse full screen (e.g. inside a frame); F11 still works there.
            void document.documentElement.requestFullscreen?.().catch(() => undefined)
          }
        >
          <Maximize size={18} aria-hidden="true" />
          <span className="visually-hidden">Full screen</span>
        </button>
      </header>

      {prizes.length === 0 ? (
        <main className="stage__main">
          <h1 className="stage__prize">No prizes yet</h1>
          <p className="stage__meta">Add prizes in the Prizes tab, then come back to draw.</p>
        </main>
      ) : (
        <main className="stage__main">
          <div className="stage__prize-row">
            <button className="stage__nav" type="button" onClick={() => changePrize(-1)} disabled={busy}>
              <ChevronLeft size={28} aria-hidden="true" />
              <span className="visually-hidden">Previous prize</span>
            </button>
            <div className="stage__prize-text">
              <p className="stage__eyebrow">
                Prize {currentIndex + 1} of {prizes.length}
              </p>
              <h1 className="stage__prize">{prize?.name}</h1>
              <p className="stage__meta">
                {remaining} of {prize?.quantity} left · {eligible} {eligible === 1 ? 'person' : 'people'} in the draw
                {prize?.groupLabel ? ` · ${prize.groupLabel} only` : ''}
                {prize?.quizId && prize.quizTop ? ` · top ${prize.quizTop} quiz players only` : ''}
              </p>
            </div>
            <button className="stage__nav" type="button" onClick={() => changePrize(1)} disabled={busy}>
              <ChevronRight size={28} aria-hidden="true" />
              <span className="visually-hidden">Next prize</span>
            </button>
          </div>

          <div className="stage__center">
            {phase.kind === 'revealing' ? (
              <RevealPlayer
                key={phase.result.drawId}
                animation={phase.animation}
                winner={phase.result.fullName}
                names={phase.names}
                onDone={finishReveal}
              />
            ) : phase.kind === 'revealed' ? (
              <WinnerCard
                name={phase.result.fullName}
                groupLabel={phase.result.groupLabel}
                prizeName={prize?.name ?? ''}
                status={revealedDraw?.status ?? 'won'}
                celebrate={revealedDraw?.status !== 'forfeited'}
              />
            ) : (
              <button
                className="stage__draw"
                type="button"
                onClick={() => void draw()}
                disabled={busy || remaining === 0 || eligible === 0}
              >
                {phase.kind === 'drawing' ? 'Drawing…' : remaining === 0 ? 'All given out' : 'Draw a winner'}
              </button>
            )}
          </div>

          {error ? (
            <p className="stage__error" role="alert">
              {error}
            </p>
          ) : null}

          {phase.kind === 'revealed' ? (
            <div className="stage__after">
              <button className="stage__action stage__action--main" type="button" onClick={() => setPhase({ kind: 'idle' })}>
                Done
              </button>
              {revealedDraw && revealedDraw.status !== 'forfeited' ? (
                <button className="stage__action" type="button" onClick={() => void toggleClaimed(revealedDraw)}>
                  {revealedDraw.status === 'claimed' ? 'Undo claimed' : 'Mark claimed'}
                </button>
              ) : null}
              <button
                className="stage__action"
                type="button"
                onClick={() => {
                  if (confirmForfeit) void forfeitAndRedraw();
                  else setConfirmForfeit(true);
                }}
              >
                {confirmForfeit ? 'Confirm no-show and redraw' : 'No-show, redraw'}
              </button>
            </div>
          ) : null}

          <p className={`stage__keys${busy ? ' stage__keys--hidden' : ''}`}>
            Space: draw{phase.kind === 'revealing' ? ' / skip' : ''} · ← →: change prize · F twice: no-show and redraw
          </p>

          {prizeWinners.length > 0 ? (
            <section className={`stage__winners${busy ? ' stage__winners--hidden' : ''}`} aria-label="Winners of this prize">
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
        </main>
      )}
    </EventThemeScope>
  );
}
