import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, Monitor, Pencil, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { Skeleton } from '../../components/Skeleton';
import { errorMessage } from '../../api/errors';
import {
  deleteQuiz,
  getHostState,
  loadQuizzes,
  quizBack,
  quizControl,
  saveQuiz,
  showQuizOnWall,
  type QuizAction,
  type QuizRow,
} from '../../api/quiz';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Countdown } from '../../components/Countdown';
import { useResource } from '../../hooks/useResource';
import { useWallPing } from '../../hooks/useWallPing';
import { ordinal } from '../../lib/ordinal';
import { useEventContext } from '../events/eventContext';
import { QuizDialog } from './QuizDialog';
import './QuizzesTab.css';

type Dialog =
  | { kind: 'add' }
  | { kind: 'edit'; quiz: QuizRow }
  | { kind: 'delete'; quiz: QuizRow }
  | { kind: 'reset'; quiz: QuizRow };

const PINGS = ['quiz', 'quiz_answer', 'wall_mode'];
/** The host's countdown and answer count stay fresh even if a ping is missed. */
const HOST_RESYNC_MS = 3_000;
const STATUS_TEXT = { draft: 'Draft', live: 'Running', finished: 'Finished' } as const;

interface HostPanelProps {
  quiz: QuizRow;
  busy: boolean;
  pingCount: number;
  onAction: (action: QuizAction, expectedIndex: number | null) => void;
  onBack: (expectedIndex: number) => void;
}

function HostPanel({ quiz, busy, pingCount, onAction, onBack }: HostPanelProps) {
  const load = useCallback(() => getHostState(quiz.id), [quiz.id]);
  const host = useResource(load);
  const { reload } = host;
  const index = quiz.currentIndex ?? 0;
  const question = quiz.questions[index];
  const isLast = index >= quiz.questions.length - 1;

  useEffect(() => {
    void reload();
  }, [pingCount, quiz.phase, quiz.currentIndex, reload]);
  useEffect(() => {
    const timer = setInterval(() => void reload(), HOST_RESYNC_MS);
    return () => clearInterval(timer);
  }, [reload]);

  if (!question) return null;
  const state = host.data;

  return (
    <section className="host" aria-labelledby="host-title">
      <div className="host__top">
        <p className="host__step">
          {quiz.title} · Question {index + 1} of {quiz.questions.length}
        </p>
        <button
          className="btn btn--small btn--quiet"
          type="button"
          disabled={busy}
          onClick={() => onAction('finish', null)}
        >
          End quiz now
        </button>
      </div>
      <h2 id="host-title" className="host__prompt">
        {question.prompt}
      </h2>
      <ol className="host__choices">
        {question.choices.map((choice, choiceIndex) => (
          <li
            key={choiceIndex}
            className={
              quiz.phase === 'reveal' && choiceIndex === question.correct ? 'host__choice host__choice--correct' : 'host__choice'
            }
          >
            <span className="host__letter">{['A', 'B', 'C', 'D'][choiceIndex]}</span>
            {choice}
            {choiceIndex === question.correct ? <span className="host__key">Correct answer</span> : null}
          </li>
        ))}
      </ol>

      <div className="host__bar">
        <p className="host__figures">
          {state ? (
            <>
              <span className="serial">
                {state.answers} of {state.players}
              </span>{' '}
              checked-in guests answered
              {quiz.phase === 'question' && state.secondsLeft !== null ? (
                <Countdown key={`${question.id}-${state.secondsLeft}`} seconds={state.secondsLeft}>
                  {(left) => (
                    <span className="host__timer tabular">
                      {left > 0 ? ` · ${Math.ceil(left)} s left` : ' · Time’s up'}
                    </span>
                  )}
                </Countdown>
              ) : null}
            </>
          ) : host.error ? (
            <span role="alert">Couldn’t load answers. {host.error}</span>
          ) : (
            'Loading answers…'
          )}
        </p>
        <div className="host__buttons">
          {quiz.phase === 'reveal' && index > 0 ? (
            <button className="btn" type="button" disabled={busy} onClick={() => onBack(index)}>
              <ChevronLeft size={16} aria-hidden="true" />
              Previous question
            </button>
          ) : null}
          {quiz.phase === 'question' ? (
            <button
              className="btn btn--primary"
              type="button"
              disabled={busy}
              onClick={() => onAction('reveal', index)}
            >
              Reveal answer
            </button>
          ) : isLast ? (
            <button className="btn btn--primary" type="button" disabled={busy} onClick={() => onAction('finish', null)}>
              Finish and show leaderboard
            </button>
          ) : (
            <button className="btn btn--primary" type="button" disabled={busy} onClick={() => onAction('next', index)}>
              Next question
            </button>
          )}
        </div>
      </div>

      {quiz.phase === 'reveal' && state && state.results.length > 0 ? (
        <table className="table host__results">
          <caption className="host__caption">Scores so far</caption>
          <thead>
            <tr>
              <th>Place</th>
              <th>Guest</th>
              <th className="num">Right</th>
              <th className="num">Points</th>
            </tr>
          </thead>
          <tbody>
            {state.results.slice(0, 10).map((row) => (
              <tr key={`${row.rank}-${row.name}`}>
                <td>{ordinal(row.rank)}</td>
                <td>{row.name}</td>
                <td className="num tabular">{row.correct}</td>
                <td className="num tabular">{row.score.toLocaleString('en-PH')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </section>
  );
}

export function QuizzesTab() {
  const { event } = useEventContext();
  const load = useCallback(() => loadQuizzes(event.id), [event.id]);
  const data = useResource(load);
  const { reload } = data;
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answerPings, setAnswerPings] = useState(0);

  useWallPing(event.slug, PINGS, (kinds) => {
    if (kinds.has('quiz_answer')) setAnswerPings((count) => count + 1);
    if (kinds.has('quiz') || kinds.has('wall_mode')) void reload();
  });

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
      await reload();
    }
  }

  if (data.data === null) {
    if (!data.error) return <Skeleton label="Loading quizzes…" />;
    return (
      <div className="notice notice--error" role="alert">
        <p>Couldn’t load quizzes. {data.error}</p>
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
          Quizzes need a database update. In Supabase, open the SQL Editor and run{' '}
          <code>supabase/migrations/0005_quiz.sql</code>, then reload this page.
        </p>
      </div>
    );
  }

  const { quizzes, wall } = data.data.data;
  const live = quizzes.find((quiz) => quiz.status === 'live');

  return (
    <div className="quizzes">
      <div className="quizzes__head">
        <p className="muted">
          You run the quiz one question at a time. Guests answer on their phones; faster right answers score more.
        </p>
        <button className="btn btn--primary" type="button" onClick={() => setDialog({ kind: 'add' })}>
          <Plus size={18} aria-hidden="true" />
          New quiz
        </button>
      </div>

      {error ? (
        <div className="notice notice--error" role="alert">
          {error}
        </div>
      ) : null}

      {live ? (
        <HostPanel
          quiz={live}
          busy={busy}
          pingCount={answerPings}
          onAction={(action, expectedIndex) => void act(() => quizControl(live.id, action, expectedIndex))}
          onBack={(expectedIndex) => void act(() => quizBack(live.id, expectedIndex))}
        />
      ) : null}

      {quizzes.length === 0 ? (
        <div className="empty">
          <h3>No quizzes yet</h3>
          <p>Write a few multiple-choice questions, then start the quiz when the room is ready.</p>
        </div>
      ) : null}

      <ul className="quiz-list">
        {quizzes.map((quiz) => {
          const onWall = wall.mode === 'quiz' && wall.quizId === quiz.id;
          return (
            <li key={quiz.id} className="quiz-row">
              <div className="quiz-row__text">
                <h3>{quiz.title}</h3>
                <p className="quiz-row__meta">
                  <span className={`tag${quiz.status === 'live' ? ' tag--ok' : ''}`}>{STATUS_TEXT[quiz.status]}</span>
                  {onWall ? <span className="tag tag--warn">On the main screen</span> : null}
                  <span>
                    {quiz.questions.length} {quiz.questions.length === 1 ? 'question' : 'questions'}
                  </span>
                </p>
              </div>
              <div className="quiz-row__actions">
                {quiz.status === 'draft' ? (
                  <button
                    className="btn btn--small btn--primary"
                    type="button"
                    disabled={busy || live !== undefined}
                    title={live ? 'Finish the running quiz first.' : undefined}
                    onClick={() =>
                      void act(async () => {
                        await quizControl(quiz.id, 'start', null);
                        await showQuizOnWall(event.id, quiz.id);
                      })
                    }
                  >
                    <Play size={16} aria-hidden="true" />
                    Start quiz
                  </button>
                ) : null}
                {quiz.status !== 'draft' ? (
                  <button
                    className="btn btn--small"
                    type="button"
                    disabled={busy}
                    onClick={() => void act(() => showQuizOnWall(event.id, onWall ? null : quiz.id))}
                  >
                    <Monitor size={16} aria-hidden="true" />
                    {onWall ? 'Show arrivals instead' : 'Show on main screen'}
                  </button>
                ) : null}
                {quiz.status === 'finished' ? (
                  <button
                    className="btn btn--small"
                    type="button"
                    disabled={busy}
                    onClick={() => setDialog({ kind: 'reset', quiz })}
                  >
                    <RotateCcw size={16} aria-hidden="true" />
                    Run again
                  </button>
                ) : null}
                {quiz.status === 'draft' ? (
                  <button
                    className="btn btn--small btn--quiet"
                    type="button"
                    aria-label={`Edit ${quiz.title}`}
                    onClick={() => setDialog({ kind: 'edit', quiz })}
                  >
                    <Pencil size={16} aria-hidden="true" />
                  </button>
                ) : null}
                {quiz.status !== 'live' ? (
                  <button
                    className="btn btn--small btn--quiet"
                    type="button"
                    aria-label={`Delete ${quiz.title}`}
                    onClick={() => setDialog({ kind: 'delete', quiz })}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {dialog?.kind === 'add' ? (
        <QuizDialog
          title="New quiz"
          submitLabel="Save quiz"
          initialTitle=""
          initialQuestions={[]}
          onClose={() => setDialog(null)}
          onSubmit={async (title, questions) => {
            await saveQuiz(event.id, null, title, questions);
            await reload();
          }}
        />
      ) : null}

      {dialog?.kind === 'edit' ? (
        <QuizDialog
          title="Edit quiz"
          submitLabel="Save"
          initialTitle={dialog.quiz.title}
          initialQuestions={dialog.quiz.questions}
          onClose={() => setDialog(null)}
          onSubmit={async (title, questions) => {
            await saveQuiz(event.id, dialog.quiz.id, title, questions);
            await reload();
          }}
        />
      ) : null}

      <ConfirmDialog
        open={dialog?.kind === 'delete'}
        title="Delete this quiz?"
        confirmLabel="Delete quiz"
        danger
        onClose={() => setDialog(null)}
        onConfirm={async () => {
          if (dialog?.kind !== 'delete') return;
          await deleteQuiz(dialog.quiz.id);
          await reload();
        }}
      >
        <p>
          {dialog?.kind === 'delete' ? <strong>{dialog.quiz.title}</strong> : null}, its questions and every answer
          will be deleted. This can’t be undone.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.kind === 'reset'}
        title="Run this quiz again?"
        confirmLabel="Clear answers"
        danger
        onClose={() => setDialog(null)}
        onConfirm={async () => {
          if (dialog?.kind !== 'reset') return;
          await quizControl(dialog.quiz.id, 'reset', null);
          await reload();
        }}
      >
        <p>
          All answers and scores for {dialog?.kind === 'reset' ? <strong>{dialog.quiz.title}</strong> : 'this quiz'} will
          be deleted and it goes back to a draft you can edit and start again. This can’t be undone.
        </p>
      </ConfirmDialog>
    </div>
  );
}
