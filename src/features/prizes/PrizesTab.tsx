import { useCallback, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Monitor, Pencil, Play, Plus, Presentation, Shuffle, Trash2 } from 'lucide-react';
import { showToast } from '../../components/toast';
import { Skeleton } from '../../components/Skeleton';
import { drawWinner, forfeitDraw, listDraws, setDrawClaimed } from '../../api/draws';
import { errorMessage } from '../../api/errors';
import { listGuests } from '../../api/guests';
import { createPrize, deletePrize, listPrizes, reorderPrizes, updatePrize, type PrizeInput } from '../../api/prizes';
import { loadQuizzes } from '../../api/quiz';
import { getScreenPrize, showRaffle } from '../../api/screen';
import type { DrawRow, PrizeRow } from '../../api/types';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useResource } from '../../hooks/useResource';
import { isAnimationId, resolveAnimation, SHUFFLE, type AnimationId } from '../../lib/raffle/animationChoice';
import { prizeRemaining } from '../../lib/raffle/eligibility';
import { useEventContext } from '../events/eventContext';
import { ANIMATIONS } from '../raffle/animations/registry';
import { PreviewDialog } from './PreviewDialog';
import { PrizeDialog } from './PrizeDialog';
import './PrizesTab.css';

type Dialog =
  | { kind: 'add' }
  | { kind: 'edit'; prize: PrizeRow }
  | { kind: 'delete'; prize: PrizeRow }
  | { kind: 'preview' };

const SAMPLE_NAMES = ['Sample Guest', 'Maria Santos', 'Juan Dela Cruz', 'Ana Reyes', 'Paolo Garcia', 'Liza Mendoza'];

const STATUS_TEXT: Record<DrawRow['status'], string> = { won: 'Won', claimed: 'Claimed', forfeited: 'No-show' };

function animationLabel(animation: string): string {
  return isAnimationId(animation) ? ANIMATIONS[animation].name : 'Shuffle';
}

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
    };
  }, [event.id]);
  const data = useResource(load);
  const { reload } = data;
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastDraw, setLastDraw] = useState<{ prizeName: string; winner: string } | null>(null);
  const lastAnimation = useRef<AnimationId | null>(null);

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

  /** Puts the prize on the main screen if it isn't there, then draws; the screen plays it. */
  function drawFor(prize: PrizeRow) {
    void act(async () => {
      setLastDraw(null);
      if (onScreenPrizeId !== prize.id) await showRaffle(event.id, prize.id);
      const animation = resolveAnimation(prize.animation, lastAnimation.current, Math.random);
      lastAnimation.current = animation;
      const result = await drawWinner(prize.id, animation);
      setLastDraw({ prizeName: prize.name, winner: result.fullName });
    });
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
      <div className="prizes__head">
        <p className="muted">
          Draw from here and the main screen plays each draw. Each winner is picked by the server.
        </p>
        <div className="prizes__actions">
          <button className="btn btn--primary" type="button" onClick={() => setDialog({ kind: 'add' })}>
            <Plus size={18} aria-hidden="true" />
            Add prize
          </button>
          <button className="btn" type="button" onClick={() => setDialog({ kind: 'preview' })}>
            <Play size={18} aria-hidden="true" />
            Preview animations
          </button>
          <a className="btn" href={`/admin/e/${event.id}/screen`} target="_blank" rel="noreferrer">
            <Presentation size={18} aria-hidden="true" />
            Open main screen
          </a>
        </div>
      </div>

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
      {lastDraw ? (
        <p className="notice notice--ok" role="status">
          {lastDraw.winner} won {lastDraw.prizeName}. The main screen is revealing it now.
        </p>
      ) : null}
      {screen?.kind === 'unavailable' ? (
        <p className="notice notice--warn">Run migration 0017 in Supabase to run the raffle on the main screen.</p>
      ) : null}
      {data.data === null && data.status === 'loading' ? <Skeleton label="Loading prizes…" /> : null}

      {data.data && prizes.length === 0 ? (
        <div className="empty">
          <h3>No prizes yet</h3>
          <p>Add each prize with how many to give away. You can limit a prize to one group and pick its animation.</p>
        </div>
      ) : null}

      <ol className="panel-list stagger">
        {prizes.map((prize, index) => {
          const winners = draws.filter((draw) => draw.prizeId === prize.id);
          const left = prizeRemaining(prize.quantity, prize.id, draws);
          return (
            <li key={prize.id} className="prize">
              <div className="prize__main">
                <span className="prize__order tabular">{index + 1}</span>
                <div className="prize__text">
                  <h3 className="prize__name">
                    {prize.name}
                    {onScreenPrizeId === prize.id ? <span className="tag tag--ok prize__on-screen">On the main screen</span> : null}
                  </h3>
                  <p className="prize__meta">
                    <span className="serial">
                      {left} of {prize.quantity} left
                    </span>
                    {' · '}
                    {prize.groupLabel ? `${prize.groupLabel} only` : 'Everyone'}
                    {prize.quizId && prize.quizTop
                      ? ` · top ${prize.quizTop} of ${quizzes.find((quiz) => quiz.id === prize.quizId)?.title ?? 'a quiz'}`
                      : ''}
                    {' · '}
                    {prize.animation === SHUFFLE ? 'Shuffle animations' : animationLabel(prize.animation)}
                    {`, ${prize.drawSeconds} seconds`}
                  </p>
                  {prize.description ? <p className="prize__description">{prize.description}</p> : null}
                </div>
                <div className="prize__buttons">
                  <button
                    className="btn btn--small btn--primary"
                    type="button"
                    disabled={busy || left === 0 || screen?.kind !== 'ok'}
                    onClick={() => drawFor(prize)}
                  >
                    <Shuffle size={16} aria-hidden="true" />
                    {left === 0 ? 'All drawn' : 'Draw'}
                  </button>
                  {onScreenPrizeId !== prize.id ? (
                    <button
                      className="btn btn--small"
                      type="button"
                      disabled={busy || screen?.kind !== 'ok'}
                      onClick={() => void act(() => showRaffle(event.id, prize.id))}
                    >
                      <Monitor size={16} aria-hidden="true" />
                      Show on screen
                    </button>
                  ) : null}
                  <span className="prize__tools">
                    <button
                      className="btn btn--small btn--quiet"
                      type="button"
                      aria-label={`Move ${prize.name} up`}
                      disabled={index === 0 || busy}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUp size={16} aria-hidden="true" />
                    </button>
                    <button
                      className="btn btn--small btn--quiet"
                      type="button"
                      aria-label={`Move ${prize.name} down`}
                      disabled={index === prizes.length - 1 || busy}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown size={16} aria-hidden="true" />
                    </button>
                    <button
                      className="btn btn--small btn--quiet"
                      type="button"
                      aria-label={`Edit ${prize.name}`}
                      onClick={() => setDialog({ kind: 'edit', prize })}
                    >
                      <Pencil size={16} aria-hidden="true" />
                    </button>
                    <button
                      className="btn btn--small btn--quiet"
                      type="button"
                      aria-label={`Delete ${prize.name}`}
                      onClick={() => setDialog({ kind: 'delete', prize })}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </span>
                </div>
              </div>
              {winners.length > 0 ? (
                <table className="table prize__winners">
                  <tbody>
                    {winners.map((winner) => (
                      <tr key={winner.id}>
                        <td className={winner.status === 'forfeited' ? 'prize__winner--forfeited' : ''}>
                          {winner.guestName}
                          {winner.guestGroup ? <span className="muted"> · {winner.guestGroup}</span> : null}
                        </td>
                        <td>
                          <span
                            className={`tag${winner.status === 'claimed' ? ' tag--ok' : winner.status === 'forfeited' ? ' tag--warn' : ''}`}
                          >
                            {STATUS_TEXT[winner.status]}
                          </span>
                        </td>
                        <td className="prize__winner-actions">
                          {winner.status !== 'forfeited' ? (
                            <>
                              <button
                                className="btn btn--small"
                                type="button"
                                disabled={busy}
                                onClick={() => void act(() => setDrawClaimed(winner.id, winner.status !== 'claimed'))}
                              >
                                {winner.status === 'claimed' ? 'Undo claimed' : 'Mark claimed'}
                              </button>
                              {winner.status === 'won' ? (
                                <button
                                  className="btn btn--small btn--quiet"
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void act(() => forfeitDraw(winner.id))}
                                >
                                  No-show
                                </button>
                              ) : null}
                            </>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
            </li>
          );
        })}
      </ol>

      {dialog?.kind === 'add' ? (
        <PrizeDialog
          title="Add a prize"
          submitLabel="Add prize"
          initial={{ name: '', description: null, quantity: 1, groupLabel: null, animation: SHUFFLE, imagePath: null }}
          groups={groups}
          quizzes={quizzes}
          onClose={() => setDialog(null)}
          onSubmit={async (prize: PrizeInput) => {
            await createPrize(event.id, prize, prizes.length);
            await reload();
            showToast(`${prize.name} added`);
          }}
        />
      ) : null}

      {dialog?.kind === 'edit' ? (
        <PrizeDialog
          title="Edit prize"
          submitLabel="Save"
          initial={dialog.prize}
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
