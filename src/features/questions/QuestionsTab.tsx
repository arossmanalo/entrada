import { useCallback, useMemo, useState } from 'react';
import { Check, EyeOff, Monitor, RotateCcw } from 'lucide-react';
import { Skeleton } from '../../components/Skeleton';
import { errorMessage } from '../../api/errors';
import type { QnaStatus } from '../../api/hub';
import { setWall } from '../../api/polls';
import {
  loadQuestions,
  setQnaStatus,
  setQuestionStatus,
  type QuestionRow,
  type QuestionStatus,
} from '../../api/questions';
import { useResource } from '../../hooks/useResource';
import { useWallPing } from '../../hooks/useWallPing';
import { formatClock } from '../../lib/time';
import { useEventContext } from '../events/eventContext';
import './QuestionsTab.css';

const PINGS = ['qna', 'wall_mode'];

const QNA_CHOICES: { value: QnaStatus; label: string; hint: string }[] = [
  { value: 'off', label: 'Off', hint: 'Guests don’t see Q&A.' },
  { value: 'open', label: 'Open', hint: 'Guests can ask and upvote.' },
  { value: 'closed', label: 'Closed', hint: 'Guests see the questions but can’t add more.' },
];

interface Section {
  status: QuestionStatus;
  title: string;
  empty: string;
}

const SECTIONS: Section[] = [
  { status: 'pending', title: 'Waiting for approval', empty: 'New questions from guests land here first.' },
  { status: 'approved', title: 'On the list', empty: 'Approved questions show here, most upvoted first.' },
  { status: 'answered', title: 'Answered', empty: 'Mark a question answered once the host has covered it.' },
  { status: 'hidden', title: 'Hidden', empty: 'Hidden questions are kept here in case you change your mind.' },
];

export function QuestionsTab() {
  const { event } = useEventContext();
  const load = useCallback(() => loadQuestions(event.id), [event.id]);
  const data = useResource(load);
  const { reload } = data;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useWallPing(event.slug, PINGS, () => void reload());

  const loaded = data.data?.kind === 'ok' ? data.data.data : null;
  const voteCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const vote of loaded?.votes ?? []) counts.set(vote.questionId, (counts.get(vote.questionId) ?? 0) + 1);
    return counts;
  }, [loaded]);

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
    if (!data.error) return <Skeleton label="Loading questions…" />;
    return (
      <div className="notice notice--error" role="alert">
        <p>Couldn’t load questions. {data.error}</p>
        <button className="btn btn--small" type="button" onClick={() => void reload()}>
          Try again
        </button>
      </div>
    );
  }
  if (data.data.kind === 'unavailable' || loaded === null) {
    return (
      <div className="notice notice--warn">
        <p>
          Q&amp;A needs a database update. In Supabase, open the SQL Editor and run{' '}
          <code>supabase/migrations/0004_questions.sql</code>, then reload this page.
        </p>
      </div>
    );
  }

  const onWall = loaded.wall.mode === 'questions';
  const votesOf = (question: QuestionRow) => voteCounts.get(question.id) ?? 0;

  function actions(question: QuestionRow) {
    const set = (status: QuestionStatus) => () => void act(() => setQuestionStatus(question.id, status));
    switch (question.status) {
      case 'pending':
        return (
          <>
            <button className="btn btn--small btn--primary" type="button" disabled={busy} onClick={set('approved')}>
              <Check size={16} aria-hidden="true" />
              Approve
            </button>
            <button className="btn btn--small" type="button" disabled={busy} onClick={set('hidden')}>
              <EyeOff size={16} aria-hidden="true" />
              Hide
            </button>
          </>
        );
      case 'approved':
        return (
          <>
            <button className="btn btn--small" type="button" disabled={busy} onClick={set('answered')}>
              <Check size={16} aria-hidden="true" />
              Mark answered
            </button>
            <button className="btn btn--small btn--quiet" type="button" disabled={busy} onClick={set('hidden')}>
              <EyeOff size={16} aria-hidden="true" />
              Hide
            </button>
          </>
        );
      case 'answered':
      case 'hidden':
        return (
          <button className="btn btn--small" type="button" disabled={busy} onClick={set('approved')}>
            <RotateCcw size={16} aria-hidden="true" />
            Back on the list
          </button>
        );
    }
  }

  return (
    <div className="qna">
      <div className="qna__controls">
        <fieldset className="qna__status">
          <legend className="field__label">Q&amp;A for guests</legend>
          <div className="qna__choices">
            {QNA_CHOICES.map((choice) => (
              <label key={choice.value} className="qna__choice">
                <input
                  type="radio"
                  name="qna-status"
                  value={choice.value}
                  checked={loaded.qnaStatus === choice.value}
                  disabled={busy}
                  onChange={() => void act(() => setQnaStatus(event.id, choice.value))}
                />
                <span>
                  <strong>{choice.label}</strong>
                  <span className="qna__hint">{choice.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="qna__wall">
          <p className="muted">
            {onWall ? 'The main screen shows the top questions, without names.' : 'The main screen isn’t showing questions.'}
          </p>
          {onWall ? (
            <button
              className="btn btn--small"
              type="button"
              disabled={busy}
              onClick={() => void act(() => setWall(event.id, { mode: 'welcome', pollId: null }))}
            >
              Show arrivals instead
            </button>
          ) : (
            <button
              className="btn btn--small"
              type="button"
              disabled={busy}
              onClick={() => void act(() => setWall(event.id, { mode: 'questions', pollId: null }))}
            >
              <Monitor size={16} aria-hidden="true" />
              Show top questions on main screen
            </button>
          )}
        </div>
      </div>

      {error ? (
        <div className="notice notice--error" role="alert">
          {error}
        </div>
      ) : null}

      {SECTIONS.map((section) => {
        const items = loaded.questions.filter((question) => question.status === section.status);
        if (section.status === 'approved') items.sort((a, b) => votesOf(b) - votesOf(a));
        if (section.status === 'pending') items.reverse();
        return (
          <section key={section.status} className="section" aria-labelledby={`qna-${section.status}`}>
            <h2 id={`qna-${section.status}`}>
              {section.title} <span className="muted tabular">({items.length})</span>
            </h2>
            {items.length === 0 ? <p className="muted">{section.empty}</p> : null}
            <ul className="qna__list">
              {items.map((question) => (
                <li key={question.id} className="qna__item">
                  <div className="qna__text">
                    <p className="qna__body">{question.body}</p>
                    <p className="qna__meta">
                      {question.askedBy} · {formatClock(question.createdAt, event.timezone)}
                      {question.status !== 'pending' ? (
                        <span className="serial">
                          {' '}
                          · {votesOf(question)} {votesOf(question) === 1 ? 'upvote' : 'upvotes'}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <div className="qna__actions">{actions(question)}</div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
