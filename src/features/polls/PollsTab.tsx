import { useCallback, useMemo, useState } from 'react';
import { Monitor, Pencil, Plus, Trophy, Trash2 } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import {
  createPoll,
  deletePoll,
  loadPolls,
  revealAward,
  rewritePoll,
  setPollStatus,
  setWall,
  type PollKind,
  type PollRow,
  type PollStatus,
  type WallSetting,
  WALL_MODE_TEXT,
} from '../../api/polls';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useResource } from '../../hooks/useResource';
import { useWallPing } from '../../hooks/useWallPing';
import { tallyVotes } from '../../lib/polls';
import { percent } from '../../lib/stats';
import { useEventContext } from '../events/eventContext';
import { ANIMATION_IDS, SHUFFLE } from '../../lib/raffle/animationChoice';
import { ANIMATIONS } from '../raffle/animations/registry';
import { PollDialog } from './PollDialog';
import './PollsTab.css';

type Dialog = { kind: 'add' } | { kind: 'edit'; poll: PollRow } | { kind: 'delete'; poll: PollRow };

const STATUS_TEXT: Record<PollStatus, string> = { draft: 'Draft', open: 'Voting open', closed: 'Closed' };
const PINGS = ['poll', 'poll_vote', 'wall_mode'];

const WORDS = {
  poll: {
    one: 'poll',
    add: 'Add poll',
    addTitle: 'Add a poll',
    editTitle: 'Edit poll',
    emptyTitle: 'No polls yet',
    empty: 'Add a question with two to eight answers. Open voting when you’re ready and put the results on the wall.',
    migration: '0003_hub_and_polls.sql',
    questionLabel: 'Question',
    optionsLabel: 'Answers',
    placeholder: 'e.g. Which song should the band play next?',
    addOption: 'Add answer',
    option: 'Answer',
  },
  award: {
    one: 'award',
    add: 'Add award',
    addTitle: 'Add an award',
    editTitle: 'Edit award',
    emptyTitle: 'No awards yet',
    empty:
      'Add an award like “Best dressed” with its nominees. Guests vote on their phones; the votes stay secret until you reveal the winner on the wall.',
    migration: '0006_awards.sql',
    questionLabel: 'Award',
    optionsLabel: 'Nominees',
    placeholder: 'e.g. Best dressed',
    addOption: 'Add nominee',
    option: 'Nominee',
  },
} as const;

/** Polls and awards share this screen; an award keeps its votes secret until the reveal. */
export function PollsTab({ kind }: { kind: PollKind }) {
  const { event } = useEventContext();
  const words = WORDS[kind];
  const load = useCallback(() => loadPolls(event.id, kind), [event.id, kind]);
  const data = useResource(load);
  const { reload } = data;
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [revealWith, setRevealWith] = useState<Record<string, string>>({});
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
        <p>
          Couldn’t load {words.one}s. {data.error}
        </p>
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
          This needs a database update. In Supabase, open the SQL Editor and run{' '}
          <code>supabase/migrations/{words.migration}</code>, then reload this page.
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
            The main screen shows{' '}
            {wallPoll ? (
              <strong>“{wallPoll.question}”</strong>
            ) : (
              WALL_MODE_TEXT[wall.mode]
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
          {words.add}
        </button>
      </div>

      {error ? (
        <div className="notice notice--error" role="alert">
          {error}
        </div>
      ) : null}

      {polls.length === 0 ? (
        <div className="empty">
          <h3>{words.emptyTitle}</h3>
          <p>{words.empty}</p>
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
                    {onWall ? <span className="tag tag--warn">On the main screen</span> : null}
                    {poll.revealedAt ? <span className="tag tag--ok">Winner revealed</span> : null}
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
                  {poll.kind === 'award' && poll.status !== 'draft' && !poll.revealedAt ? (
                    <>
                      <select
                        className="select poll__reveal-select"
                        aria-label={`Reveal animation for ${poll.question}`}
                        value={revealWith[poll.id] ?? SHUFFLE}
                        onChange={(changeEvent) => {
                          const value = changeEvent.target.value;
                          setRevealWith((current) => ({ ...current, [poll.id]: value }));
                        }}
                      >
                        <option value={SHUFFLE}>Any animation</option>
                        {ANIMATION_IDS.map((id) => (
                          <option key={id} value={id}>
                            {ANIMATIONS[id].name}
                          </option>
                        ))}
                      </select>
                      <button
                        className="btn btn--small btn--primary"
                        type="button"
                        disabled={busy || total === 0}
                        title={total === 0 ? 'Nobody has voted yet.' : undefined}
                        onClick={() => void act(() => revealAward(poll.id, revealWith[poll.id] ?? SHUFFLE))}
                      >
                        <Trophy size={16} aria-hidden="true" />
                        Reveal winner on main screen
                      </button>
                    </>
                  ) : null}
                  {poll.status !== 'draft' ? (
                    <button
                      className="btn btn--small"
                      type="button"
                      disabled={busy || onWall}
                      onClick={() => void act(() => setWall(event.id, { mode: 'poll', pollId: poll.id }))}
                    >
                      <Monitor size={16} aria-hidden="true" />
                      {onWall ? 'Showing on main screen' : 'Show on main screen'}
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
          title={words.addTitle}
          submitLabel={words.add}
          labels={words}
          initialQuestion=""
          initialOptions={[]}
          onClose={() => setDialog(null)}
          onSubmit={async (question, options) => {
            await createPoll(event.id, kind, question, options, polls.length);
            await reload();
          }}
        />
      ) : null}

      {dialog?.kind === 'edit' ? (
        <PollDialog
          title={words.editTitle}
          submitLabel="Save"
          labels={words}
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
        title={`Delete this ${words.one}?`}
        confirmLabel={`Delete ${words.one}`}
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
