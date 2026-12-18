import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import { answerQuiz, type HubQuiz, type HubQuizLive } from '../../api/hub';
import { Countdown } from '../../components/Countdown';
import { ordinal } from '../../lib/ordinal';

const LETTERS = ['A', 'B', 'C', 'D'];

interface Props {
  quiz: HubQuiz;
  slug: string;
  token: string;
  onAnswered: () => void;
}

function standing(score: number, rank: number | null, players: number): string {
  if (rank === null) return `${score.toLocaleString('en-PH')} points`;
  return `${score.toLocaleString('en-PH')} points · ${ordinal(rank)} of ${players}`;
}

function LiveQuestion({ quiz, slug, token, onAnswered }: Props & { quiz: HubQuizLive }) {
  const [sending, setSending] = useState<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const chosen = quiz.myChoice ?? picked;
  const revealed = quiz.phase === 'reveal';

  async function answer(choice: number) {
    if (sending !== null || chosen !== null || revealed) return;
    setSending(choice);
    setError(null);
    try {
      await answerQuiz(slug, token, quiz.questionId, choice);
      setPicked(choice);
      onAnswered();
    } catch (answerError: unknown) {
      setError(errorMessage(answerError));
      onAnswered();
    } finally {
      setSending(null);
    }
  }

  return (
    <section className="public__panel hub-quiz" aria-labelledby="quiz-prompt">
      <p className="hub-quiz__step">
        {quiz.title} · Question {quiz.index + 1} of {quiz.total}
      </p>
      <h2 id="quiz-prompt">{quiz.prompt}</h2>

      {!revealed && quiz.secondsLeft !== null ? (
        <Countdown key={`${quiz.questionId}-${quiz.secondsLeft}`} seconds={quiz.secondsLeft}>
          {(left) => (
            <p className="hub-quiz__timer" aria-live="off">
              <span className="tabular">{Math.ceil(left)}</span> s left
            </p>
          )}
        </Countdown>
      ) : null}

      <div className="hub-quiz__choices" role="group" aria-label="Answers">
        {quiz.choices.map((choice, index) => {
          const isMine = chosen === index;
          const isCorrect = revealed && quiz.correctIndex === index;
          const classes = ['hub-quiz__choice'];
          if (isMine) classes.push('hub-quiz__choice--mine');
          if (isCorrect) classes.push('hub-quiz__choice--correct');
          return (
            <button
              key={index}
              className={classes.join(' ')}
              type="button"
              aria-pressed={isMine}
              disabled={chosen !== null || revealed || sending !== null}
              onClick={() => void answer(index)}
            >
              <span className="hub-quiz__letter" aria-hidden="true">
                {LETTERS[index]}
              </span>
              <span className="hub-quiz__text">{choice}</span>
              {isCorrect ? (
                <span className="hub-quiz__mark">
                  <Check size={18} aria-hidden="true" /> Correct
                </span>
              ) : revealed && isMine ? (
                <span className="hub-quiz__mark">
                  <X size={18} aria-hidden="true" /> Your answer
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {error ? (
        <p className="ev-alert" role="alert">
          {error}
        </p>
      ) : null}
      <p className="hub-quiz__status" aria-live="polite">
        {revealed
          ? `${quiz.myPoints ? `+${quiz.myPoints} points` : 'No points this time'}. ${standing(quiz.myScore, quiz.myRank, quiz.players)}`
          : chosen !== null
            ? 'Answer locked in. Watch the big screen for the answer.'
            : 'Pick one. You can’t change it, and faster right answers score more.'}
      </p>
    </section>
  );
}

/** The trivia quiz on a guest's phone: answer the open question, then see how you did. */
export function QuizCard(props: Props) {
  const { quiz } = props;
  if (quiz.kind === 'finished') {
    return (
      <section className="public__panel hub-quiz" aria-labelledby="quiz-done">
        <p className="hub-quiz__step">{quiz.title}</p>
        <h2 id="quiz-done">Quiz over</h2>
        <p className="hub-quiz__final">{standing(quiz.myScore, quiz.myRank, quiz.players)}</p>
      </section>
    );
  }
  return <LiveQuestion {...props} quiz={quiz} key={quiz.questionId} />;
}
