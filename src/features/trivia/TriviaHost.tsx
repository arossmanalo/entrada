import { useCallback, useEffect, type ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import { getTriviaHostState, type TriviaHostState, type TriviaMove, type TriviaRow } from '../../api/trivia';
import { useResource } from '../../hooks/useResource';
import { ordinal } from '../../lib/ordinal';

/** Who pressed first reaches the host within this even if a ping is missed. */
const RESYNC_MS = 3_000;
const LETTERS = ['A', 'B', 'C', 'D'];

interface Props {
  trivia: TriviaRow;
  busy: boolean;
  /** Goes up whenever something changed, so the panel looks again. */
  pulse: number;
  onMove: (move: TriviaMove, step: number) => void;
  onFinish: () => void;
}

/** One line on where the question stands, and whose turn it is. */
function Standing({ trivia, state }: { trivia: TriviaRow; state: TriviaHostState }) {
  const { floor, phase } = state;
  if (phase === 'ready') return <p className="trivia-host__line">Nobody sees this question until you open it.</p>;
  if (phase === 'open') {
    return (
      <p className="trivia-host__line">
        The button is on {state.players === 1 ? 'the one checked-in guest’s phone' : `${state.players} guests’ phones`}.
        Waiting for the first to press.
      </p>
    );
  }
  if (!floor) {
    return (
      <p className="trivia-host__line">
        {phase === 'reveal' ? 'The answer is on the main screen.' : 'The guest who pressed is no longer on the guest list.'}
      </p>
    );
  }
  const question = state.index === null ? undefined : trivia.questions[state.index];
  const said = question && 'choices' in question && floor.choice !== null ? question.choices[floor.choice] : undefined;
  const line =
    floor.correct === null
      ? trivia.answerMode === 'phone'
        ? 'pressed first and is answering on their phone. If they say it out loud instead, mark it here.'
        : 'pressed first. Listen to their answer, then mark it.'
      : `${floor.correct ? 'got it right' : 'got it wrong'}${said ? ` with “${said}”` : ''}.`;
  return (
    <p className="trivia-host__line" role="status">
      <strong className="trivia-host__name">{floor.name}</strong> {line}
    </p>
  );
}

/** The buttons for what can happen next, the likeliest one marked. */
function Moves({
  state,
  isLast,
  busy,
  onMove,
  onFinish,
}: {
  state: TriviaHostState;
  isLast: boolean;
  busy: boolean;
  onMove: (move: TriviaMove) => void;
  onFinish: () => void;
}) {
  const { floor, phase } = state;
  const button = (move: TriviaMove, content: ReactNode, look = '') => (
    <button className={`btn ${look}`.trim()} type="button" disabled={busy} onClick={() => onMove(move)}>
      {content}
    </button>
  );
  const onward = (look: string) =>
    isLast ? (
      <button className={`btn ${look}`.trim()} type="button" disabled={busy} onClick={onFinish}>
        Finish and show the scores
      </button>
    ) : (
      button('next', 'Open next question', look)
    );

  if (phase === 'ready') return <div className="host__buttons">{button('open', 'Open the question', 'btn--primary')}</div>;
  if (phase === 'open') return <div className="host__buttons">{button('reveal', 'Nobody knows, show the answer')}</div>;
  if (phase === 'closed' && floor?.correct === null) {
    return (
      <div className="trivia-host__verdict">
        {button('correct', <><Check size={22} aria-hidden="true" /> Correct</>, 'btn--primary')}
        {button('incorrect', <><X size={22} aria-hidden="true" /> Incorrect</>)}
      </div>
    );
  }
  if (phase === 'closed') {
    return (
      <div className="host__buttons">
        {button('open', floor ? 'Open to everyone else' : 'Open the button again', 'btn--primary')}
        {button('reveal', 'Show the answer')}
        {onward('')}
        {floor ? button('correct', 'Change to correct', 'btn--quiet') : null}
      </div>
    );
  }
  return (
    <div className="host__buttons">
      {onward('btn--primary')}
      {floor?.correct ? button('incorrect', 'Change to incorrect', 'btn--quiet') : null}
    </div>
  );
}

/** The host's controls for the running trivia. */
export function TriviaHost({ trivia, busy, pulse, onMove, onFinish }: Props) {
  const load = useCallback(() => getTriviaHostState(trivia.id), [trivia.id]);
  const host = useResource(load);
  const { reload } = host;
  useEffect(() => {
    if (pulse > 0) void reload();
  }, [pulse, reload]);
  useEffect(() => {
    const timer = setInterval(() => void reload(), RESYNC_MS);
    return () => clearInterval(timer);
  }, [reload]);

  const state = host.data;
  const index = state?.index ?? null;
  const question = index === null ? undefined : trivia.questions[index];
  const others = state?.missed.filter((name) => name !== state.floor?.name) ?? [];

  return (
    <section className="host" aria-labelledby="trivia-host-title">
      <div className="host__top">
        <p className="host__step">
          {trivia.title}
          {index === null ? '' : ` · Question ${index + 1} of ${trivia.questions.length}`}
        </p>
        <button className="btn btn--small btn--quiet" type="button" disabled={busy} onClick={onFinish}>
          End trivia now
        </button>
      </div>
      {host.error ? (
        <p className="notice notice--error" role="alert">
          Couldn’t load where the trivia stands. {host.error}
        </p>
      ) : null}
      {state && question ? (
        <>
          <h2 id="trivia-host-title" className="host__prompt">
            {question.prompt}
          </h2>
          {'answer' in question ? (
            <p className="trivia-host__answer">
              <span className="host__key">Answer</span> {question.answer}
            </p>
          ) : (
            <ol className="host__choices">
              {question.choices.map((choice, choiceIndex) => (
                <li key={choiceIndex} className="host__choice">
                  <span className="host__letter">{LETTERS[choiceIndex]}</span>
                  {choice}
                  {choiceIndex === question.correct ? <span className="host__key">Correct answer</span> : null}
                </li>
              ))}
            </ol>
          )}
          <Standing trivia={trivia} state={state} />
          {others.length > 0 ? <p className="host__step">Already tried: {others.join(', ')}</p> : null}
          <Moves
            state={state}
            isLast={index === trivia.questions.length - 1}
            busy={busy}
            onMove={(move) => onMove(move, state.step)}
            onFinish={onFinish}
          />
          {state.phase === 'reveal' && state.results.length > 0 ? (
            <table className="table host__results">
              <caption className="host__caption">Right answers so far</caption>
              <thead>
                <tr>
                  <th>Place</th>
                  <th>Guest</th>
                  <th className="num">Right</th>
                </tr>
              </thead>
              <tbody>
                {state.results.slice(0, 10).map((row) => (
                  <tr key={`${row.rank}-${row.name}`}>
                    <td>{ordinal(row.rank)}</td>
                    <td>{row.name}</td>
                    <td className="num tabular">{row.correct}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </>
      ) : (
        <h2 id="trivia-host-title" className="host__prompt">
          {host.error ? trivia.title : 'Loading the question…'}
        </h2>
      )}
    </section>
  );
}
