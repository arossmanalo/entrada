import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Monitor, Play, RotateCcw, Trash2 } from 'lucide-react';
import {
  bingoControl,
  callBingoNumber,
  createBingoGame,
  deleteBingoGame,
  getBingoHostState,
  loadBingoGames,
  type BingoGameRow,
} from '../../api/bingo';
import { Skeleton } from '../../components/Skeleton';
import { errorMessage } from '../../api/errors';
import { setWall } from '../../api/polls';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useResource } from '../../hooks/useResource';
import { useWallPing } from '../../hooks/useWallPing';
import { bingoLabel } from '../../lib/bingo';
import { formatClock } from '../../lib/time';
import { useEventContext } from '../events/eventContext';
import './BingoTab.css';

const PINGS = ['bingo'];
const STATUS_TEXT = { draft: 'Not started', live: 'Running', finished: 'Finished' } as const;

function HostPanel({ game, timezone, onChanged }: { game: BingoGameRow; timezone: string; onChanged: () => void }) {
  const load = useCallback(() => getBingoHostState(game.id), [game.id]);
  const host = useResource(load);
  const { reload } = host;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { event } = useEventContext();

  useWallPing(event.slug, PINGS, () => void reload());
  useEffect(() => {
    const timer = setInterval(() => void reload(), 5_000);
    return () => clearInterval(timer);
  }, [reload]);

  async function act(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (actionError: unknown) {
      setError(errorMessage(actionError));
    } finally {
      setBusy(false);
      await reload();
      onChanged();
    }
  }

  const state = host.data;
  const last = state?.called[state.called.length - 1];
  return (
    <section className="bingo-host" aria-labelledby="bingo-host-title">
      <div className="bingo-host__top">
        <h2 id="bingo-host-title">{game.title}</h2>
        <button className="btn btn--small btn--quiet" type="button" disabled={busy} onClick={() => void act(() => bingoControl(game.id, 'finish'))}>
          End game
        </button>
      </div>
      <div className="bingo-host__call">
        <p className="bingo-host__last" aria-live="polite">
          {last !== undefined ? bingoLabel(last) : 'No numbers yet'}
        </p>
        <button
          className="btn btn--primary bingo-host__button"
          type="button"
          disabled={busy || !state || state.called.length >= 75}
          onClick={() => state && void act(() => callBingoNumber(game.id, state.called.length))}
        >
          {busy ? 'Calling…' : 'Call next number'}
        </button>
      </div>
      {state ? (
        <p className="muted">
          <span className="serial">{state.called.length}</span> of 75 called · <span className="serial">{state.players}</span>{' '}
          {state.players === 1 ? 'card' : 'cards'} in play
          {state.called.length > 1 ? ` · earlier: ${state.called.slice(0, -1).slice(-8).reverse().map(bingoLabel).join(', ')}` : ''}
        </p>
      ) : host.error ? (
        <p className="notice notice--error" role="alert">
          Couldn’t load the game. {host.error}
        </p>
      ) : (
        <Skeleton label="Loading the game…" />
      )}
      {error ? (
        <div className="notice notice--error" role="alert">
          {error}
        </div>
      ) : null}
      {state && state.winners.length > 0 ? (
        <ol className="bingo-host__winners">
          {state.winners.map((winner, index) => (
            <li key={`${winner.claimedAt}-${winner.name}`}>
              <strong>BINGO {index + 1}:</strong> {winner.name} · {formatClock(winner.claimedAt, timezone)}
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

export function BingoTab() {
  const { event } = useEventContext();
  const load = useCallback(() => loadBingoGames(event.id), [event.id]);
  const data = useResource(load);
  const { reload } = data;
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'delete' | 'reset'; game: BingoGameRow } | null>(null);

  useWallPing(event.slug, PINGS, () => void reload());

  async function act(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (actionError: unknown) {
      setError(errorMessage(actionError));
    } finally {
      setBusy(false);
      await reload();
    }
  }

  async function add(formEvent: FormEvent) {
    formEvent.preventDefault();
    const name = title.trim();
    if (!name) {
      setError('Give the game a name, like “Bingo round 1”.');
      return;
    }
    await act(async () => {
      await createBingoGame(event.id, name);
      setTitle('');
    });
  }

  if (data.data === null) {
    if (!data.error) return <Skeleton label="Loading bingo…" />;
    return (
      <div className="notice notice--error" role="alert">
        <p>Couldn’t load bingo. {data.error}</p>
        <button className="btn btn--small" type="button" onClick={() => void reload()}>
          Try again
        </button>
      </div>
    );
  }
  if (data.data.kind === 'unavailable') {
    return (
      <div className="notice notice--warn">
        <p>
          Bingo needs a database update. In Supabase, open the SQL Editor and run <code>supabase/migrations/0007_bingo.sql</code>{' '}
          (and the later scripts), then reload this page.
        </p>
      </div>
    );
  }

  const games = data.data.games;
  const live = games.find((game) => game.status === 'live');

  return (
    <div className="bingo">
      <p className="muted">
        Every checked-in guest gets their own card on their phone when the game starts. You call numbers here; the main
        screen shows them, and the server checks every BINGO.
      </p>
      {error ? (
        <div className="notice notice--error" role="alert">
          {error}
        </div>
      ) : null}
      {live ? <HostPanel game={live} timezone={event.timezone} onChanged={() => void reload()} /> : null}

      <form className="bingo__add" onSubmit={(formEvent) => void add(formEvent)}>
        <label className="field">
          <span className="field__label">New game</span>
          <input className="input" value={title} maxLength={120} placeholder="e.g. Bingo round 1" onChange={(changeEvent) => setTitle(changeEvent.target.value)} />
        </label>
        <button className="btn" type="submit" disabled={busy}>
          Add game
        </button>
      </form>

      {games.length === 0 ? (
        <div className="empty">
          <h3>No bingo games yet</h3>
          <p>Add a game, then start it when the room is ready.</p>
        </div>
      ) : (
        <ul className="bingo__list">
          {games.map((game) => (
            <li key={game.id} className="bingo__row">
              <div>
                <h3>{game.title}</h3>
                <span className={`tag${game.status === 'live' ? ' tag--ok' : ''}`}>{STATUS_TEXT[game.status]}</span>
              </div>
              <div className="bingo__actions">
                {game.status === 'draft' ? (
                  <button
                    className="btn btn--small btn--primary"
                    type="button"
                    disabled={busy || live !== undefined}
                    title={live ? 'End the running game first.' : undefined}
                    onClick={() =>
                      void act(async () => {
                        await bingoControl(game.id, 'start');
                        await setWall(event.id, { mode: 'bingo', pollId: null });
                      })
                    }
                  >
                    <Play size={16} aria-hidden="true" /> Start game
                  </button>
                ) : null}
                {game.status !== 'draft' ? (
                  <button className="btn btn--small" type="button" disabled={busy} onClick={() => void act(() => setWall(event.id, { mode: 'bingo', pollId: null }))}>
                    <Monitor size={16} aria-hidden="true" /> Show on main screen
                  </button>
                ) : null}
                {game.status === 'finished' ? (
                  <button className="btn btn--small" type="button" disabled={busy} onClick={() => setConfirm({ kind: 'reset', game })}>
                    <RotateCcw size={16} aria-hidden="true" /> Play again
                  </button>
                ) : null}
                {game.status !== 'live' ? (
                  <button
                    className="btn btn--small btn--quiet"
                    type="button"
                    aria-label={`Delete ${game.title}`}
                    onClick={() => setConfirm({ kind: 'delete', game })}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.kind === 'reset' ? 'Play this game again?' : 'Delete this game?'}
        confirmLabel={confirm?.kind === 'reset' ? 'Clear cards and calls' : 'Delete game'}
        danger
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (!confirm) return;
          if (confirm.kind === 'reset') await bingoControl(confirm.game.id, 'reset');
          else await deleteBingoGame(confirm.game.id);
          await reload();
        }}
      >
        <p>
          {confirm?.kind === 'reset'
            ? 'Every card, call and winner of this game will be cleared, and guests get new cards next time. This can’t be undone.'
            : 'The game, its cards, calls and winners will be deleted. This can’t be undone.'}
        </p>
      </ConfirmDialog>
    </div>
  );
}
