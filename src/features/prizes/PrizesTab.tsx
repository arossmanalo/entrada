import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Presentation, Shuffle, Square } from 'lucide-react';
import { showToast } from '../../components/toast';
import { Skeleton } from '../../components/Skeleton';
import { cancelDraw, drawWinner, forfeitDraw, listDraws, setDrawClaimed } from '../../api/draws';
import { errorMessage } from '../../api/errors';
import { listGuests } from '../../api/guests';
import { createPrize, deletePrize, listPrizes, reorderPrizes, updatePrize, type PrizeInput } from '../../api/prizes';
import { loadQuizzes } from '../../api/quiz';
import { getScreenPrize, showRaffle } from '../../api/screen';
import type { PrizeRow } from '../../api/types';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useResource } from '../../hooks/useResource';
import { resolveAnimation, SHUFFLE, type AnimationId } from '../../lib/raffle/animationChoice';
import { DRAW_SECONDS } from '../../lib/raffle/drawLength';
import { prizeRemaining } from '../../lib/raffle/eligibility';
import { playsUntil, type PlayingDraw } from '../../lib/raffle/playingDraw';
import { useEventContext } from '../events/eventContext';
import { setSoundWanted } from '../raffle/audio/stageAudio';
import { MainScreenLink } from '../screen/MainScreenLink';
import { AddPrizeForm } from './AddPrizeForm';
import { DrawDialog, type DrawStyle } from './DrawDialog';
import { PreviewDialog } from './PreviewDialog';
import { PrizeDialog } from './PrizeDialog';
import { PrizeItem } from './PrizeItem';
import { RaffleSoundSwitch } from './RaffleSoundSwitch';
import { usePlayingDraw } from './usePlayingDraw';
import './PrizesTab.css';

type Dialog =
  | { kind: 'draw' }
  | { kind: 'edit'; prize: PrizeRow }
  | { kind: 'delete'; prize: PrizeRow }
  | { kind: 'preview' };

const SAMPLE_NAMES = ['Sample Guest', 'Maria Santos', 'Juan Dela Cruz', 'Ana Reyes', 'Paolo Garcia', 'Liza Mendoza'];

export function PrizesTab() {
  const { event } = useEventContext();
  const load = useCallback(async () => {
    const [prizes, draws, guests, quizzes, screen] = await Promise.all([
      listPrizes(event.id),
      listDraws(event.id),
      listGuests(event.id),
      loadQuizzes(event.id),
      getScreenPrize(event.id),
    ]);
    return {
      screen,
      prizes,
      draws,
      guests,
      quizzes: quizzes.kind === 'ok' ? quizzes.data.quizzes.map((quiz) => ({ id: quiz.id, title: quiz.title })) : [],
      loadedAt: Date.now(),
    };
  }, [event.id]);
  const data = useResource(load);
  const { reload, setData } = data;
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [style, setStyle] = useState<DrawStyle>({ animation: SHUFFLE, seconds: DRAW_SECONDS.usual });
  const [started, setStarted] = useState<PlayingDraw | null>(null);
  const lastAnimation = useRef<AnimationId | null>(null);
  const playing = usePlayingDraw(data.data, started);

  // Preview animations plays in this page, and follows the same switch.
  useEffect(() => setSoundWanted(event.raffleSound), [event.raffleSound]);

  const prizes = useMemo(() => data.data?.prizes ?? [], [data.data]);
  const draws = useMemo(() => data.data?.draws ?? [], [data.data]);
  const guests = useMemo(() => data.data?.guests ?? [], [data.data]);
  const quizzes = useMemo(() => data.data?.quizzes ?? [], [data.data]);
  const groups = useMemo(
    () => [...new Set(guests.map((guest) => guest.groupLabel).filter((group): group is string => group !== null))].sort(),
    [guests],
  );
  const previewNames = guests.length >= 2 ? guests.map((guest) => guest.fullName) : SAMPLE_NAMES;

  async function act(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      await reload();
    } catch (actionError: unknown) {
      setError(errorMessage(actionError));
    } finally {
      setBusy(false);
    }
  }

  const screen = data.data?.screen ?? null;
  const onScreenPrizeId = screen?.kind === 'ok' && screen.raffleOnScreen ? (screen.prizeId ?? prizes[0]?.id ?? null) : null;
  const drawable = prizes
    .map((prize) => ({ prize, left: prizeRemaining(prize.quantity, prize.id, draws) }))
    .filter(({ left }) => left > 0);
  const nextPrize = (drawable.find(({ prize }) => prize.id === onScreenPrizeId) ?? drawable[0])?.prize ?? null;
  const playingPrize = prizes.find((prize) => prize.id === playing?.prizeId) ?? null;
  // Told only once the room has seen it.
  const lastWinner = playing ? null : (draws.find((draw) => draw.id === started?.drawId) ?? null);
  const lastPrize = prizes.find((prize) => prize.id === lastWinner?.prizeId) ?? null;

  /** Puts the prize on the main screen if it isn't there, then draws; the screen plays it. */
  async function draw(prizeId: string, chosen: DrawStyle) {
    const prize = prizes.find((row) => row.id === prizeId);
    if (!prize) throw new Error('That prize is no longer in the list. Pick another one.');
    setError(null);
    setStarted(null);
    // The main screen takes a draw's length from its prize.
    if (prize.drawSeconds !== chosen.seconds) await updatePrize(prize.id, { drawSeconds: chosen.seconds });
    if (onScreenPrizeId !== prize.id) await showRaffle(event.id, prize.id);
    const animation = resolveAnimation(chosen.animation, lastAnimation.current, Math.random);
    const { drawId } = await drawWinner(prize.id, animation);
    lastAnimation.current = animation;
    setStyle(chosen);
    setStarted({ drawId, prizeId: prize.id, until: playsUntil(Date.now(), chosen.seconds) });
    // Not waited for: the draw is on, and it must be possible to stop it on a slow connection.
    void reload();
  }

  async function stopDraw({ drawId }: PlayingDraw) {
    if (stopping) return;
    setStopping(true);
    setError(null);
    try {
      await cancelDraw(drawId);
      setStarted(null);
      setData((current) => ({ ...current, draws: current.draws.filter((row) => row.id !== drawId) }));
      showToast('Draw stopped. Nobody won, and the prize can be drawn again.');
    } catch (stopError: unknown) {
      setError(`Couldn’t stop the draw. ${errorMessage(stopError)}`);
    } finally {
      setStopping(false);
    }
    void reload();
  }

  function move(index: number, delta: number) {
    const order = prizes.map((prize) => prize.id);
    const target = index + delta;
    const a = order[index];
    const b = order[target];
    if (a === undefined || b === undefined) return;
    order[index] = b;
    order[target] = a;
    void act(() => reorderPrizes(order));
  }

  return (
    <div className="prizes">
      <div className="prizes__bar">
        <AddPrizeForm
          onAdd={async (name, quantity) => {
            await createPrize(
              event.id,
              { name, description: null, quantity, groupLabel: null, imagePath: null },
              prizes.length,
            );
            await reload();
            showToast(`${name} added`);
          }}
        />
        {/* One button in one place, so the host never has to look for the way to stop. */}
        <button
          className={`btn prizes__draw ${playing ? 'prizes__draw--stop' : 'btn--primary'}`}
          type="button"
          disabled={playing ? stopping : busy || nextPrize === null || screen?.kind !== 'ok'}
          onClick={() => (playing ? void stopDraw(playing) : setDialog({ kind: 'draw' }))}
        >
          {playing ? <Square size={18} aria-hidden="true" /> : <Shuffle size={18} aria-hidden="true" />}
          {playing ? (stopping ? 'Stopping…' : 'Stop draw') : 'Draw'}
        </button>
      </div>
      <RaffleSoundSwitch />

      {data.error ? (
        <div className="notice notice--error" role="alert">
          <p>Couldn’t load prizes. {data.error}</p>
          <button className="btn btn--small" type="button" onClick={() => void reload()}>
            Try again
          </button>
        </div>
      ) : null}
      {error ? (
        <div className="notice notice--error" role="alert">
          {error}
        </div>
      ) : null}
      <div role="status">
        {playing ? (
          <p className="notice notice--warn">
            Drawing {playingPrize?.name ?? 'a prize'} on the main screen. If this is a mistake, stop it and nobody wins.
          </p>
        ) : lastWinner && lastPrize ? (
          <p className="notice notice--ok">
            {lastWinner.guestName} won {lastPrize.name}.
          </p>
        ) : null}
      </div>
      {screen?.kind === 'unavailable' ? (
        <p className="notice notice--warn">Run migration 0017 in Supabase to run the raffle on the main screen.</p>
      ) : null}
      {data.data === null && data.status === 'loading' ? <Skeleton label="Loading prizes…" /> : null}

      {data.data && prizes.length === 0 ? (
        <div className="empty">
          <h3>No prizes yet</h3>
          <p>Type a prize above and add it. When you’re ready, Draw asks which prize and which animation.</p>
        </div>
      ) : null}

      <ol className="panel-list stagger">
        {prizes.map((prize, index) => (
          <PrizeItem
            key={prize.id}
            prize={prize}
            place={index + 1}
            isLast={index === prizes.length - 1}
            left={prizeRemaining(prize.quantity, prize.id, draws)}
            quizTitle={prize.quizId ? (quizzes.find((quiz) => quiz.id === prize.quizId)?.title ?? 'a quiz') : null}
            winners={draws.filter((row) => row.prizeId === prize.id && row.id !== playing?.drawId)}
            onScreen={onScreenPrizeId === prize.id}
            drawing={playing?.prizeId === prize.id}
            canShow={screen?.kind === 'ok' && playing === null}
            busy={busy}
            onShow={() => void act(() => showRaffle(event.id, prize.id))}
            onMove={(delta) => move(index, delta)}
            onEdit={() => setDialog({ kind: 'edit', prize })}
            onDelete={() => setDialog({ kind: 'delete', prize })}
            onClaimed={(winner, claimed) => void act(() => setDrawClaimed(winner.id, claimed))}
            onNoShow={(winner) => void act(() => forfeitDraw(winner.id))}
          />
        ))}
      </ol>

      <div className="prizes__more">
        <button className="btn btn--small" type="button" onClick={() => setDialog({ kind: 'preview' })}>
          <Play size={16} aria-hidden="true" />
          Preview animations
        </button>
        <MainScreenLink className="btn btn--small" eventId={event.id}>
          <Presentation size={16} aria-hidden="true" />
          Open main screen
        </MainScreenLink>
      </div>

      {dialog?.kind === 'draw' && nextPrize ? (
        <DrawDialog
          prizes={drawable}
          initialPrizeId={nextPrize.id}
          initialStyle={style}
          onClose={() => setDialog(null)}
          onDraw={draw}
        />
      ) : null}

      {dialog?.kind === 'edit' ? (
        <PrizeDialog
          prize={dialog.prize}
          groups={groups}
          quizzes={quizzes}
          onClose={() => setDialog(null)}
          onSubmit={async (prize: PrizeInput) => {
            await updatePrize(dialog.prize.id, prize);
            await reload();
            showToast('Prize saved');
          }}
        />
      ) : null}

      <ConfirmDialog
        open={dialog?.kind === 'delete'}
        title="Delete this prize?"
        confirmLabel="Delete prize"
        danger
        onClose={() => setDialog(null)}
        onConfirm={async () => {
          if (dialog?.kind !== 'delete') return;
          await deletePrize(dialog.prize.id);
          await reload();
          showToast(`${dialog.prize.name} deleted`);
        }}
      >
        <p>
          {dialog?.kind === 'delete' ? <strong>{dialog.prize.name}</strong> : null} and its list of winners will be
          deleted. This can’t be undone.
        </p>
      </ConfirmDialog>

      {dialog?.kind === 'preview' ? (
        <PreviewDialog theme={event.theme} names={previewNames} onClose={() => setDialog(null)} />
      ) : null}
    </div>
  );
}
