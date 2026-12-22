import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import { answerTrivia, buzzTrivia, type HubTrivia, type HubTriviaLive } from '../../api/trivia';

const LETTERS = ['A', 'B', 'C', 'D'];
/**
 * The choices come up right where the button was, so the second half of an excited double
 * tap would pick one. They wait this long before they can be tapped.
 */
const SETTLE_MS = 700;

interface Props {
  trivia: HubTrivia;
  slug: string;
  token: string;
  /** Loads the trivia again; resolves once this page shows where it now stands. */
  onChanged: () => Promise<void>;
}

/** Runs one request at a time and shows the result, or why it failed. */
function useSend(onChanged: () => Promise<void>) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(request: () => Promise<unknown>) {
    if (sending) return;
    setSending(true);
    setError(null);
    try {
      await request();
    } catch (sendError: unknown) {
      setError(errorMessage(sendError));
    }
    await onChanged();
    setSending(false);
  }

  return { sending, error, send };
}

function SendError({ error }: { error: string | null }) {
  return error ? (
    <p className="ev-alert" role="alert">
      {error}
    </p>
  ) : null;
}

function Buzzer({ trivia, slug, token, onChanged }: Props & { trivia: HubTriviaLive }) {
  const { sending, error, send } = useSend(onChanged);
  return (
    <>
      <SendError error={error} />
      <button
        className="hub-trivia__button"
        type="button"
        disabled={sending}
        onClick={() => void send(() => buzzTrivia(slug, token, trivia.questionId))}
      >
        {sending ? 'Sending…' : 'I know it'}
      </button>
      <p className="hub-quiz__status">Be the first to press and you get to answer.</p>
    </>
  );
}

function PickAnswer({ trivia, choices, slug, token, onChanged }: Props & { trivia: HubTriviaLive; choices: string[] }) {
  const { sending, error, send } = useSend(onChanged);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      <div className="hub-quiz__choices" role="group" aria-label="Answers">
        {choices.map((choice, index) => (
          <button
            key={index}
            className="hub-quiz__choice"
            type="button"
            disabled={sending || !settled}
            onClick={() => void send(() => answerTrivia(slug, token, trivia.questionId, index))}
          >
            <span className="hub-quiz__letter" aria-hidden="true">
              {LETTERS[index]}
            </span>
            <span className="hub-quiz__text">{choice}</span>
          </button>
        ))}
      </div>
      <SendError error={error} />
    </>
  );
}

/** The line that says whose turn it is, or how it went. */
function Outcome({ title, detail, verdict }: { title: string; detail: string; verdict?: boolean }) {
  return (
    <div className="hub-trivia__outcome" role="status">
      <p className="hub-trivia__headline">
        {verdict === undefined ? null : verdict ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
        {title}
      </p>
      <p>{detail}</p>
    </div>
  );
}

function LiveQuestion(props: Props & { trivia: HubTriviaLive }) {
  const { trivia } = props;
  const { phase, holder, mine, verdict, answer } = trivia;

  function body() {
    if (phase === 'reveal') {
      const detail = `The answer is ${answer ?? 'on the main screen'}.`;
      if (verdict && mine) return <Outcome title="You got it right" detail={detail} verdict />;
      if (verdict && holder) return <Outcome title={`${holder} got it right`} detail={detail} verdict />;
      return <Outcome title="Nobody got this one" detail={detail} />;
    }
    if (phase === 'open' || holder === null) {
      if (trivia.missed) return <Outcome title="You’ve had your go" detail="The others can try this one now." />;
      if (phase === 'open') return <Buzzer {...props} trivia={trivia} />;
      return <Outcome title="Hold on" detail="The host is about to open the question again." />;
    }
    if (verdict === false) {
      return mine ? (
        <Outcome title="Not this time" detail="You can play again on the next question." verdict={false} />
      ) : (
        <Outcome
          title={`${holder} got it wrong`}
          detail={trivia.missed ? 'The others may get another try.' : 'Be ready: the host may open the button again.'}
          verdict={false}
        />
      );
    }
    if (!mine) return <Outcome title={`${holder} was first`} detail="Listen for their answer." />;
    if (trivia.choices) {
      return (
        <>
          <Outcome title="You were first" detail="Pick your answer. You can’t change it." />
          <PickAnswer {...props} trivia={trivia} choices={trivia.choices} />
        </>
      );
    }
    return <Outcome title="You were first" detail="Say your answer out loud so the host can hear it." />;
  }

  return (
    <section className="public__panel hub-quiz hub-trivia" aria-labelledby="trivia-prompt">
      <p className="hub-quiz__step">
        {trivia.title} · Question {trivia.index + 1} of {trivia.total}
      </p>
      <h2 id="trivia-prompt">{trivia.prompt}</h2>
      {body()}
    </section>
  );
}

/** Trivia on a guest's phone: the button, then your turn or somebody else's. */
export function TriviaCard(props: Props) {
  const { trivia } = props;
  switch (trivia.kind) {
    case 'ready':
      return (
        <section className="public__panel hub-quiz hub-trivia" aria-labelledby="trivia-ready">
          <h2 id="trivia-ready">{trivia.title}</h2>
          <p className="hub-quiz__status">
            Keep this page open. A button appears here with each question, and the first to press it gets to answer.
          </p>
        </section>
      );
    case 'finished':
      return (
        <section className="public__panel hub-quiz hub-trivia" aria-labelledby="trivia-done">
          <p className="hub-quiz__step">{trivia.title}</p>
          <h2 id="trivia-done">Trivia over</h2>
          <p className="hub-quiz__final">
            {trivia.myCorrect === 0 ? 'Thanks for playing' : `You got ${trivia.myCorrect} of ${trivia.total} right`}
          </p>
        </section>
      );
    case 'live':
      // Its own per question and phase, so an error or a tap in progress never carries over.
      return <LiveQuestion {...props} trivia={trivia} key={`${trivia.questionId}-${trivia.phase}`} />;
  }
}
