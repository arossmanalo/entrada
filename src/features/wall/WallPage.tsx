import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { getWallState, type WallPoll, type WallQuestion, type WallQuiz } from '../../api/hub';
import { Check } from 'lucide-react';
import { checkInUrl } from '../../lib/checkInLink';
import { ordinal } from '../../lib/ordinal';
import { resolveAnimation } from '../../lib/raffle/animationChoice';
import { RevealPlayer } from '../raffle/RevealPlayer';
import { WinnerCard } from '../raffle/WinnerCard';
import { ArrivalSpotlight } from './ArrivalSpotlight';
import { QuizTimer } from './QuizTimer';
import { isFullScreenExtra, WallExtraView } from './WallExtras';
import { wallSceneKey } from './wallScene';
import { getPublicEvent, getRecentArrivals } from '../../api/public';
import { assetUrl } from '../../api/storage';
import { EventThemeScope } from '../../components/EventThemeScope';
import { QrImage } from '../../components/QrImage';
import { useResource } from '../../hooks/useResource';
import { PublicMessage } from '../checkin/PublicShell';
import { KineticText } from '../../components/KineticText';
import { RollingNumber } from '../../components/RollingNumber';
import { useWallPing } from '../../hooks/useWallPing';
import { percent } from '../../lib/stats';
import './WallPage.css';

const SHOWN = 10;
/** Up to this many answers stand as columns; more read better as rows. */
const MAX_COLUMNS = 5;
const PINGS = ['check_in', 'poll', 'poll_vote', 'wall_mode', 'qna', 'quiz', 'quiz_answer', 'bingo', 'teams', 'pick', 'timer', 'photos'];
/** The ping is the fast path; this resync covers missed messages and reconnects. */
const RESYNC_MS = 30_000;

/** Plays once per reveal (the parent keys it by the reveal time), then shows the winner. */
function AwardReveal({ poll }: { poll: WallPoll }) {
  const [animation] = useState(() => resolveAnimation(poll.revealAnimation, null, Math.random));
  const [done, setDone] = useState(false);
  const winners = poll.winners ?? [];
  const winner = winners[0];

  if (winner === undefined) {
    return (
      <section className="wall__award">
        <p className="wall__waiting">Nobody voted for “{poll.question}”.</p>
      </section>
    );
  }
  if (winners.length > 1) {
    return (
      <section className="wall__award" aria-live="polite">
        <WinnerCard name={winners.join(' & ')} groupLabel="It’s a tie" prizeName={poll.question} status="won" celebrate />
      </section>
    );
  }
  return (
    <section className="wall__award" aria-live="polite">
      {done ? (
        <WinnerCard name={winner} groupLabel={null} prizeName={poll.question} status="won" celebrate />
      ) : (
        <RevealPlayer
          animation={animation}
          winner={winner}
          names={poll.options.map((option) => option.label)}
          onDone={() => setDone(true)}
        />
      )}
    </section>
  );
}

function PollResults({ poll, hubUrl }: { poll: WallPoll; hubUrl: string }) {
  if (poll.kind === 'award' && poll.revealedAt) return <AwardReveal key={poll.revealedAt} poll={poll} />;
  if (poll.kind === 'award') {
    return (
      <section className="wall__poll" aria-live="polite">
        <p className="wall__arrivals-title">{poll.status === 'open' ? 'Vote now' : 'Voting closed'}</p>
        <h2 className="wall__poll-question">
          <KineticText text={poll.question} delayMs={200} />
        </h2>
        <ul className="wall__nominees">
          {poll.options.map((option, index) => (
            <li key={`${index}-${option.label}`}>{option.label}</li>
          ))}
        </ul>
        <p className="wall__poll-foot">
          {poll.total} {poll.total === 1 ? 'vote' : 'votes'} so far · the winner is revealed here
          {poll.status === 'open' ? ` · Vote on your phone at ${hubUrl.replace(/^https?:\/\//, '')}` : ''}
        </p>
      </section>
    );
  }
  const columns = poll.options.length <= MAX_COLUMNS;
  const top = Math.max(0, ...poll.options.map((option) => option.votes ?? 0));
  return (
    <section className="wall__poll" aria-live="polite">
      <p className="wall__arrivals-title">{poll.status === 'open' ? 'Live poll' : 'Final results'}</p>
      <h2 className="wall__poll-question">
        <KineticText text={poll.question} delayMs={200} />
      </h2>
      <ol className={columns ? 'wall__poll-options wall__poll-options--columns' : 'wall__poll-options'}>
        {poll.options.map((option, index) => {
          const votes = option.votes ?? 0;
          const share = percent(votes, poll.total);
          const leading = poll.total > 0 && votes === top;
          return (
            <li
              key={`${index}-${option.label}`}
              className={leading ? 'wall__poll-option wall__poll-option--leading' : 'wall__poll-option'}
            >
              <div className="wall__poll-row">
                <span className="wall__poll-label">{option.label}</span>
                <span className="wall__poll-share">{share}%</span>
              </div>
              <span className="wall__poll-bar" aria-hidden="true">
                <span
                  className="wall__poll-fill"
                  style={{ transform: columns ? `scaleY(${share / 100})` : `scaleX(${share / 100})` }}
                />
              </span>
            </li>
          );
        })}
      </ol>
      <p className="wall__poll-foot">
        {poll.total} {poll.total === 1 ? 'vote' : 'votes'}
        {poll.status === 'open' ? ` · Answer on your phone at ${hubUrl.replace(/^https?:\/\//, '')}` : ''}
      </p>
    </section>
  );
}

function TopQuestions({ questions, hubUrl }: { questions: WallQuestion[]; hubUrl: string }) {
  return (
    <section className="wall__poll" aria-live="polite">
      <p className="wall__arrivals-title">Questions for the host</p>
      {questions.length === 0 ? (
        <p className="wall__waiting">Questions appear here once the host approves them.</p>
      ) : (
        <ol className="wall__questions">
          {questions.map((question, index) => (
            <li key={`${index}-${question.body}`} className="wall__question">
              <span className="wall__question-body">{question.body}</span>
              <span className="wall__question-votes tabular">{question.votes}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="wall__poll-foot">Ask and upvote on your phone at {hubUrl.replace(/^https?:\/\//, '')}</p>
    </section>
  );
}

const LETTERS = ['A', 'B', 'C', 'D'];

function QuizWall({ quiz, hubUrl }: { quiz: WallQuiz; hubUrl: string }) {
  if (quiz.kind === 'finished') {
    return (
      <section className="wall__poll" aria-live="polite">
        <p className="wall__arrivals-title">{quiz.title} · Final scores</p>
        {quiz.leaderboard.length === 0 ? (
          <p className="wall__waiting">Nobody answered this time.</p>
        ) : (
          <ol className="wall__board">
            {quiz.leaderboard.map((row) => (
              <li key={`${row.rank}-${row.name}`} className="wall__board-row">
                <span className="wall__board-rank">{ordinal(row.rank)}</span>
                <span className="wall__board-name">{row.name}</span>
                <span className="wall__board-score tabular">{row.score.toLocaleString('en-PH')}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    );
  }

  const revealed = quiz.phase === 'reveal';
  const totalAnswers = quiz.counts?.reduce((sum, count) => sum + count, 0) ?? 0;
  return (
    <section className="wall__poll" aria-live="polite">
      <div className="wall__quiz-top">
        <p className="wall__arrivals-title">
          {quiz.title} · Question {quiz.index + 1} of {quiz.total}
        </p>
        {!revealed && quiz.secondsLeft !== null ? <QuizTimer key={quiz.index} seconds={quiz.secondsLeft} /> : null}
      </div>
      <h2 className="wall__poll-question">
        <KineticText key={quiz.prompt} text={quiz.prompt} delayMs={200} />
      </h2>
      <ol className={revealed ? 'wall__quiz-choices wall__quiz-choices--revealed' : 'wall__quiz-choices'}>
        {quiz.choices.map((choice, index) => {
          const isCorrect = revealed && quiz.correctIndex === index;
          const count = quiz.counts?.[index] ?? 0;
          const share = totalAnswers === 0 ? 0 : count / totalAnswers;
          return (
            <li key={index} className={isCorrect ? 'wall__quiz-choice wall__quiz-correct' : 'wall__quiz-choice'}>
              <span className="wall__quiz-letter">{LETTERS[index]}</span>
              <span className="wall__quiz-text">{choice}</span>
              {revealed ? (
                <span className="wall__quiz-count tabular">
                  {isCorrect ? <Check size={32} aria-label="Correct answer" /> : null}
                  {count}
                </span>
              ) : null}
              {revealed ? (
                <span className="wall__quiz-fill" aria-hidden="true" style={{ transform: `scaleX(${share})` }} />
              ) : null}
            </li>
          );
        })}
      </ol>
      <p className="wall__poll-foot">
        {quiz.answers} {quiz.answers === 1 ? 'answer' : 'answers'}
        {revealed ? '' : ` · Play on your phone at ${hubUrl.replace(/^https?:\/\//, '')}`}
      </p>
    </section>
  );
}

/**
 * Everything the main screen can show apart from the raffle. `raffle` stays mounted from the
 * start, so it knows which draws are new, and takes over the view while the host has the
 * raffle on screen. Without it the raffle mode shows the arrivals.
 */
export function WallView({
  eventId,
  slug,
  checkInCode,
  raffle,
}: {
  eventId: string;
  slug: string;
  checkInCode: string | null;
  raffle?: (onScreen: boolean) => ReactNode;
}) {
  const load = useCallback(async () => {
    const [event, arrivals, wall] = await Promise.all([
      getPublicEvent(slug),
      getRecentArrivals(slug, SHOWN),
      getWallState(slug),
    ]);
    return { event, arrivals, wall };
  }, [slug]);
  const data = useResource(load);
  const { reload } = data;

  useEffect(() => {
    const timer = setInterval(() => void reload(), RESYNC_MS);
    return () => clearInterval(timer);
  }, [reload]);

  useWallPing(slug, PINGS, () => void reload());

  if (!data.data) {
    return <PublicMessage title={data.error ? 'Couldn’t load the wall' : 'Loading…'}>{data.error ? <p>{data.error}</p> : null}</PublicMessage>;
  }
  const event = data.data.event;
  if (!event) {
    return (
      <PublicMessage title="Event not found">
        <p>The wall works once the event is open. Check the link or the event status.</p>
      </PublicMessage>
    );
  }

  const logo = assetUrl(event.logoPath);
  const hubUrl = `${window.location.origin}/e/${event.slug}/me`;
  const venueQrUrl = checkInUrl(window.location.origin, event.slug, checkInCode);
  const canSelfCheckIn = event.status === 'open' && event.selfCheckinEnabled;
  // Opened without the host's link, the wall has no code, so it points to the printed sign.
  const canShowQr = !event.checkinLocked || checkInCode !== null;
  const count = event.checkedInCount;
  const arrivals = data.data.arrivals.map((arrival) => ({
    key: `${arrival.checkedInAt}-${arrival.firstName}`,
    firstName: arrival.firstName,
  }));
  const newest = arrivals[0] ?? null;
  const wall = data.data.wall;
  const raffleOnScreen = wall.mode === 'raffle' && raffle !== undefined;

  return (
    <>
      {raffle ? raffle(raffleOnScreen) : null}
      {raffleOnScreen ? null : (
        <EventThemeScope
          key={wallSceneKey(wall)}
          theme={event.theme}
          className={`event-stage scene-enter scene-enter--room ${
            wall.mode === 'welcome' || wall.mode === 'raffle'
              ? 'wall wall--arrivals'
              : (wall.mode === 'poll' && wall.poll.kind === 'award' && wall.poll.revealedAt) ||
                  (wall.mode === 'extra' && isFullScreenExtra(wall.extra))
                ? 'wall wall--reveal'
                : 'wall wall--poll'
          }`}
        >
          <header className="wall__head">
            {logo ? <img className="wall__logo" src={logo} alt="" /> : null}
            <h1 className="wall__title">
              <KineticText text={event.name} />
            </h1>
          </header>

          {wall.mode === 'poll' ? <PollResults poll={wall.poll} hubUrl={hubUrl} /> : null}
          {wall.mode === 'questions' ? <TopQuestions questions={wall.questions} hubUrl={hubUrl} /> : null}
          {wall.mode === 'quiz' ? <QuizWall quiz={wall.quiz} hubUrl={hubUrl} /> : null}
          {wall.mode === 'extra' ? <WallExtraView extra={wall.extra} eventId={eventId} slug={slug} hubUrl={hubUrl} /> : null}

          <section className="wall__count" aria-live="polite">
            <RollingNumber className="wall__number" value={count} />
            <span className="wall__label">{count === 1 ? 'guest has arrived' : 'guests have arrived'}</span>
          </section>

          {wall.mode === 'welcome' || wall.mode === 'raffle' ? (
            <ArrivalSpotlight newestKey={newest?.key ?? null} firstName={newest?.firstName ?? ''} />
          ) : null}

          <section className="wall__arrivals" aria-label="Latest arrivals">
            <p className="wall__arrivals-title">Just arrived</p>
            {arrivals.length === 0 ? <p className="wall__waiting">The first name appears here as soon as someone checks in.</p> : null}
            <ol className="wall__list">
              {arrivals.map((arrival, index) => (
                <li key={arrival.key} className={index === 0 ? 'wall__name wall__name--new' : 'wall__name'}>
                  {index === 0 ? <KineticText text={arrival.firstName} /> : arrival.firstName}
                </li>
              ))}
            </ol>
          </section>

          {canSelfCheckIn && canShowQr ? (
            <aside className="wall__qr">
              <div className="wall__qr-code">
                <QrImage value={venueQrUrl} size={280} label="QR code to the check-in page" />
              </div>
              <div>
                <p className="wall__qr-title">Scan to check in</p>
                {event.checkinLocked ? null : <p className="wall__qr-url">{venueQrUrl.replace(/^https?:\/\//, '')}</p>}
              </div>
            </aside>
          ) : null}
        </EventThemeScope>
      )}
    </>
  );
}
