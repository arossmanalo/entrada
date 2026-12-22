import { useCallback, useState } from 'react';
import { Monitor, Pencil, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import { setMainScreen } from '../../api/screen';
import {
  deleteTrivia,
  loadTrivias,
  saveTrivia,
  triviaControl,
  triviaMove,
  type TriviaRow,
} from '../../api/trivia';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Skeleton } from '../../components/Skeleton';
import { useResource } from '../../hooks/useResource';
import { QUICK_GAP_MS, useWallPing } from '../../hooks/useWallPing';
import { useEventContext } from '../events/eventContext';
import { TriviaDialog } from './TriviaDialog';
import { TriviaHost } from './TriviaHost';
import '../quiz/QuizzesTab.css';
import './TriviasTab.css';

type Dialog =
  | { kind: 'add' }
  | { kind: 'edit'; trivia: TriviaRow }
  | { kind: 'delete'; trivia: TriviaRow }
  | { kind: 'reset'; trivia: TriviaRow };

const PINGS = ['trivia', 'wall_mode'];
const STATUS_TEXT = { draft: 'Draft', live: 'Running', finished: 'Finished' } as const;
const MODE_TEXT = { phone: 'Answered on the phone', host: 'Answered out loud' } as const;

export function TriviasTab() {
  const { event } = useEventContext();
  const load = useCallback(() => loadTrivias(event.id), [event.id]);
  const data = useResource(load);
  const { reload } = data;
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pulse, setPulse] = useState(0);

  const refresh = useCallback(async () => {
    setPulse((count) => count + 1);
    await reload();
  }, [reload]);
  useWallPing(event.slug, PINGS, () => void refresh(), QUICK_GAP_MS);

  async function act(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (actionError: unknown) {
      setError(errorMessage(actionError));
    } finally {
      setBusy(false);
      await refresh();
    }
  }

  if (data.data === null) {
    if (!data.error) return <Skeleton label="Loading trivia…" />;
    return (
      <div className="notice notice--error" role="alert">
        <p>Couldn’t load trivia. {data.error}</p>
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
          Trivia needs a database update. In Supabase, open the SQL Editor and run{' '}
          <code>supabase/migrations/0020_trivia.sql</code>, then reload this page.
        </p>
      </div>
    );
  }

  const { trivias, onScreenId } = data.data.data;
  const live = trivias.find((trivia) => trivia.status === 'live');

  return (
    <div className="quizzes">
      <div className="quizzes__head">
        <p className="muted">
          Open a question and a button appears on every guest’s phone. The first to press it gets to answer, and their
          name goes up on the main screen.
        </p>
        <button className="btn btn--primary" type="button" onClick={() => setDialog({ kind: 'add' })}>
          <Plus size={18} aria-hidden="true" />
          New trivia
        </button>
      </div>

      {error ? (
        <div className="notice notice--error" role="alert">
          {error}
        </div>
      ) : null}

      {live ? (
        <TriviaHost
          key={live.id}
          trivia={live}
          busy={busy}
          pulse={pulse}
          onMove={(move, step) => void act(() => triviaMove(live.id, move, step))}
          onFinish={() => void act(() => triviaControl(live.id, 'finish'))}
        />
      ) : null}

      {trivias.length === 0 ? (
        <div className="empty">
          <h3>No trivia yet</h3>
          <p>Write a few questions and choose how guests answer, then start it when the room is ready.</p>
        </div>
      ) : null}

      <ul className="panel-list">
        {trivias.map((trivia) => {
          const onScreen = trivia.id === onScreenId;
          return (
            <li key={trivia.id} className="quiz-row">
              <div className="quiz-row__text">
                <h3>{trivia.title}</h3>
                <p className="quiz-row__meta">
                  <span className={`tag${trivia.status === 'live' ? ' tag--ok' : ''}`}>{STATUS_TEXT[trivia.status]}</span>
                  {onScreen ? <span className="tag tag--ok">On the main screen</span> : null}
                  <span>
                    {trivia.questions.length} {trivia.questions.length === 1 ? 'question' : 'questions'}
                  </span>
                  <span>{MODE_TEXT[trivia.answerMode]}</span>
                </p>
              </div>
              <div className="quiz-row__actions">
                {trivia.status === 'draft' ? (
                  <button
                    className="btn btn--small btn--primary"
                    type="button"
                    disabled={busy || live !== undefined}
                    title={live ? 'Finish the running trivia first.' : undefined}
                    onClick={() =>
                      void act(async () => {
                        await triviaControl(trivia.id, 'start');
                        await setMainScreen(event.id, { mode: 'trivia', triviaId: trivia.id });
                      })
                    }
                  >
                    <Play size={16} aria-hidden="true" />
                    Start trivia
                  </button>
                ) : (
                  <button
                    className="btn btn--small"
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void act(() =>
                        setMainScreen(event.id, onScreen ? { mode: 'welcome' } : { mode: 'trivia', triviaId: trivia.id }),
                      )
                    }
                  >
                    <Monitor size={16} aria-hidden="true" />
                    {onScreen ? 'Show arrivals instead' : 'Show on main screen'}
                  </button>
                )}
                {trivia.status === 'finished' ? (
                  <button
                    className="btn btn--small"
                    type="button"
                    disabled={busy}
                    onClick={() => setDialog({ kind: 'reset', trivia })}
                  >
                    <RotateCcw size={16} aria-hidden="true" />
                    Run again
                  </button>
                ) : null}
                {trivia.status === 'draft' ? (
                  <button
                    className="btn btn--small btn--quiet"
                    type="button"
                    aria-label={`Edit ${trivia.title}`}
                    onClick={() => setDialog({ kind: 'edit', trivia })}
                  >
                    <Pencil size={16} aria-hidden="true" />
                  </button>
                ) : null}
                {trivia.status !== 'live' ? (
                  <button
                    className="btn btn--small btn--quiet"
                    type="button"
                    aria-label={`Delete ${trivia.title}`}
                    onClick={() => setDialog({ kind: 'delete', trivia })}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {dialog?.kind === 'add' || dialog?.kind === 'edit' ? (
        <TriviaDialog
          title={dialog.kind === 'add' ? 'New trivia' : 'Edit trivia'}
          submitLabel={dialog.kind === 'add' ? 'Save trivia' : 'Save'}
          initial={dialog.kind === 'add' ? null : dialog.trivia}
          onClose={() => setDialog(null)}
          onSubmit={async (input) => {
            const id = dialog.kind === 'add' ? null : dialog.trivia.id;
            await saveTrivia(event.id, id, input.title, input.answerMode, input.questions);
            await reload();
          }}
        />
      ) : null}

      <ConfirmDialog
        open={dialog?.kind === 'delete'}
        title="Delete this trivia?"
        confirmLabel="Delete trivia"
        danger
        onClose={() => setDialog(null)}
        onConfirm={async () => {
          if (dialog?.kind !== 'delete') return;
          await deleteTrivia(dialog.trivia.id);
          await reload();
        }}
      >
        <p>
          {dialog?.kind === 'delete' ? <strong>{dialog.trivia.title}</strong> : null}, its questions and who got them
          right will be deleted. This can’t be undone.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.kind === 'reset'}
        title="Run this trivia again?"
        confirmLabel="Clear results"
        danger
        onClose={() => setDialog(null)}
        onConfirm={async () => {
          if (dialog?.kind !== 'reset') return;
          await triviaControl(dialog.trivia.id, 'reset');
          await reload();
        }}
      >
        <p>
          Who got each question right in {dialog?.kind === 'reset' ? <strong>{dialog.trivia.title}</strong> : 'this trivia'}{' '}
          will be cleared, and it goes back to a draft you can edit and start again. This can’t be undone.
        </p>
      </ConfirmDialog>
    </div>
  );
}
