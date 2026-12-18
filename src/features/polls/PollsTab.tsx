import { useCallback, useMemo, useState } from 'react';
import { Monitor, Pencil, Plus, Trash2 } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import {
  createPoll,
  deletePoll,
  loadPolls,
  rewritePoll,
  setPollStatus,
  setWall,
  type PollRow,
  type PollStatus,
  type WallSetting,
} from '../../api/polls';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useResource } from '../../hooks/useResource';
import { useWallPing } from '../../hooks/useWallPing';
import { tallyVotes } from '../../lib/polls';
import { percent } from '../../lib/stats';
import { useEventContext } from '../events/eventContext';
import { PollDialog } from './PollDialog';
import './PollsTab.css';

type Dialog = { kind: 'add' } | { kind: 'edit'; poll: PollRow } | { kind: 'delete'; poll: PollRow };

const STATUS_TEXT: Record<PollStatus, string> = { draft: 'Draft', open: 'Voting open', closed: 'Closed' };
const PINGS = ['poll', 'poll_vote', 'wall_mode'];

export function PollsTab() {
  const { event } = useEventContext();
  const load = useCallback(() => loadPolls(event.id), [event.id]);
  const data = useResource(load);
  const { reload } = data;
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useWallPing(event.slug, PINGS, () => void reload());

  const loaded = data.data?.kind === 'ok' ? data.data.data : null;
  const polls = useMemo(() => loaded?.polls ?? [], [loaded]);
  const votes = useMemo(() => loaded?.votes ?? [], [loaded]);
  const wall: WallSetting = loaded?.wall ?? { mode: 'welcome', pollId: null };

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

  if (data.data === null) {
    if (!data.error) return <p className="muted">Loading polls…</p>;
    return (
      <div className="notice notice--error" role="alert">
        <p>Couldn’t load polls. {data.error}</p>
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
          Polls need a database update. In Supabase, open the SQL Editor and run{' '}
          <code>supabase/migrations/0003_hub_and_polls.sql</code>, then reload this page.
        </p>
      </div>
    );
  }

  const wallPoll = wall.mode === 'poll' ? polls.find((poll) => poll.id === wall.pollId) : undefined;
  const hubUrl = `${window.location.origin}/e/${event.slug}/me`;

  return (
    <div className="polls">
      <div className="polls__head">
        <div className="polls__intro">
          <p>
            Guests answer on their phones at <strong>{hubUrl.replace(/^https?:\/\//, '')}</strong>. The page opens
            after they check in.
          </p>
          <p className="muted">
            The welcome wall shows{' '}
            {wallPoll ? (
              <strong>the results of “{wallPoll.question}”</strong>
            ) : wall.mode === 'questions' ? (
              'the top questions'
            ) : wall.mode === 'quiz' ? (
              'the quiz'
            ) : (
              'the arrivals'
            )}
            .
            {wall.mode !== 'welcome' ? (
              <>
                {' '}
                <button
                  className="link-button"
                  type="button"
                  disabled={busy}
                  onClick={() => void act(() => setWall(event.id, { mode: 'welcome', pollId: null }))}
                >
                  Show arrivals instead
                </button>
              </>
            ) : null}
          </p>
        </div>
        <button className="btn btn--primary" type="button" onClick={() => setDialog({ kind: 'add' })}>
          <Plus size={18} aria-hidden="true" />
          Add poll
        </button>
      </div>

      {error ? (
        <div className="notice notice--error" role="alert">
          {error}
        </div>
      ) : null}

      {polls.length === 0 ? (
        <div className="empty">
          <h3>No polls yet</h3>
          <p>Add a question with two to eight answers. Open voting when you’re ready and put the results on the wall.</p>
        </div>
      ) : null}

      <ol className="poll-list">
        {polls.map((poll) => {
          const pollVotes = votes.filter((vote) => vote.pollId === poll.id);
          const { tallies, total } = tallyVotes(
            poll.options.map((option) => option.id),
            pollVotes,
          );
          const onWall = wall.mode === 'poll' && wall.pollId === poll.id;
          return (
            <li key={poll.id} className="poll">
              <div className="poll__top">
                <div className="poll__title">
                  <h3>{poll.question}</h3>
                  <p className="poll__meta">
                    <span className={`tag${poll.status === 'open' ? ' tag--ok' : ''}`}>{STATUS_TEXT[poll.status]}</span>
                    {onWall ? <span className="tag tag--warn">On the wall</span> : null}
                    <span className="tabular">
                      {total} {total === 1 ? 'vote' : 'votes'}
                    </span>
                  </p>
                </div>
                <div className="poll__actions">
                  {poll.status === 'open' ? (
                    <button
                      className="btn btn--small"
                      type="button"
                      disabled={busy}
                      onClick={() => void act(() => setPollStatus(poll.id, 'closed'))}
                    >
                      Close voting
                    </button>
                  ) : (
                    <button
                      className="btn btn--small btn--primary"
                      type="button"
                      disabled={busy}
                      onClick={() => void act(() => setPollStatus(poll.id, 'open'))}
                    >
                      {poll.status === 'draft' ? 'Open voting' : 'Reopen voting'}
                    </button>
                  )}
                  {poll.status !== 'draft' ? (
                    <button
                      className="btn btn--small"
                      type="button"
                      disabled={busy || onWall}
                      onClick={() => void act(() => setWall(event.id, { mode: 'poll', pollId: poll.id }))}
                    >
                      <Monitor size={16} aria-hidden="true" />
                      {onWall ? 'Showing on wall' : 'Show on wall'}
                    </button>
                  ) : null}
                  {poll.status === 'draft' ? (
                    <button
                      className="btn btn--small btn--quiet"
                      type="button"
                      aria-label={`Edit ${poll.question}`}
                      onClick={() => setDialog({ kind: 'edit', poll })}
                    >
                      <Pencil size={16} aria-hidden="true" />
                    </button>
                  ) : null}
                  <button
                    className="btn btn--small btn--quiet"
                    type="button"
                    aria-label={`Delete ${poll.question}`}
                    onClick={() => setDialog({ kind: 'delete', poll })}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>
              <ul className="poll__results" aria-label="Results">
                {poll.options.map((option, index) => {
                  const count = tallies[index]?.votes ?? 0;
                  const share = percent(count, total);
                  return (
                    <li key={option.id} className="poll__result">
                      <span className="poll__label">{option.label}</span>
                      <span className="poll__bar" aria-hidden="true">
                        <span className="poll__fill" style={{ width: `${share}%` }} />
                      </span>
                      <span className="poll__count tabular">
                        {count} · {share}%
                      </span>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>

      {dialog?.kind === 'add' ? (
        <PollDialog
          title="Add a poll"
          submitLabel="Add poll"
          initialQuestion=""
          initialOptions={[]}
          onClose={() => setDialog(null)}
          onSubmit={async (question, options) => {
            await createPoll(event.id, question, options, polls.length);
            await reload();
          }}
        />
      ) : null}

      {dialog?.kind === 'edit' ? (
        <PollDialog
          title="Edit poll"
          submitLabel="Save"
          initialQuestion={dialog.poll.question}
          initialOptions={dialog.poll.options.map((option) => option.label)}
          onClose={() => setDialog(null)}
          onSubmit={async (question, options) => {
            await rewritePoll(dialog.poll.id, question, options);
            await reload();
          }}
        />
      ) : null}

      <ConfirmDialog
        open={dialog?.kind === 'delete'}
        title="Delete this poll?"
        confirmLabel="Delete poll"
        danger
        onClose={() => setDialog(null)}
        onConfirm={async () => {
          if (dialog?.kind !== 'delete') return;
          await deletePoll(dialog.poll.id);
          await reload();
        }}
      >
        <p>
          {dialog?.kind === 'delete' ? <strong>{dialog.poll.question}</strong> : null} and all its votes will be
          deleted. This can’t be undone.
        </p>
      </ConfirmDialog>
    </div>
  );
}
