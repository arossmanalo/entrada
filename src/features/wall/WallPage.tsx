import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { getWallState, type WallPoll, type WallQuestion, type WallQuiz } from '../../api/hub';
import { getPublicEvent, getRecentArrivals } from '../../api/public';
import { assetUrl } from '../../api/storage';
import { QrImage } from '../../components/QrImage';
import { useResource } from '../../hooks/useResource';
import { useWallPing } from '../../hooks/useWallPing';
import { checkInUrl } from '../../lib/checkInLink';
import { ordinal } from '../../lib/ordinal';
import { resolveAnimation } from '../../lib/raffle/animationChoice';
import { percent } from '../../lib/stats';
import { PublicMessage } from '../checkin/PublicShell';
import { RevealPlayer } from '../raffle/RevealPlayer';
import { WinnerCard } from '../raffle/WinnerCard';
import { FitText } from '../stage/FitText';
import { Ornament } from '../stage/Ornament';
import { StageSet } from '../stage/StageSet';
import { ArrivalSpotlight } from './ArrivalSpotlight';
import { QuizTimer } from './QuizTimer';
import { TitleCard } from './TitleCard';
import { isFullScreenExtra, WallExtraView } from './WallExtras';
import { wallSceneKey } from './wallScene';
import './WallPage.css';

/** The title card names only the last few; the rest cover a burst of arrivals between resyncs. */
const SHOWN = 10;
/** More answers than this split into two columns so they all fit on the card. */
const ONE_COLUMN_MAX = 4;
const PINGS = ['check_in', 'poll', 'poll_vote', 'wall_mode', 'qna', 'quiz', 'quiz_answer', 'bingo', 'teams', 'pick', 'timer', 'photos'];
/** The ping is the fast path; this resync covers missed messages and reconnects. */
const RESYNC_MS = 30_000;

/** A question across the top of the card, as large as it goes. Keyed by its text to write in anew. */
function Question({ text }: { text: string }) {
  return (
    <h2 className="scene__question">
      <FitText key={text} className="write-in" text={text} aspect={5.6} />
    </h2>
  );
}

function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, '');
}

/** Plays once per reveal (the parent keys it by the reveal time), then shows the winner. */
function AwardReveal({ poll }: { poll: WallPoll }) {
  const [animation] = useState(() => resolveAnimation(poll.revealAnimation, null, Math.random));
  const [done, setDone] = useState(false);
  const winners = poll.winners ?? [];
  const winner = winners[0];

  if (winner === undefined) {
    return (
      <section className="scene scene--centre">
        <p className="scene__note">Nobody voted for “{poll.question}”.</p>
      </section>
    );
  }
  if (winners.length > 1) {
    return (
      <section className="scene scene--centre" aria-live="polite">
        <WinnerCard name={winners.join(' & ')} groupLabel="It’s a tie" prizeName={poll.question} status="won" celebrate />
      </section>
    );
  }
  return (
    <section className="scene scene--centre" aria-live="polite">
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
  const where = poll.status === 'open' ? `Vote on your phone at ${shortUrl(hubUrl)}` : 'Voting has closed';
  const votes = `${poll.total} ${poll.total === 1 ? 'vote' : 'votes'}`;
  if (poll.kind === 'award') {
    return (
      <section className="scene" aria-live="polite">
        <Question text={poll.question} />
        <Ornament />
        <ul className={poll.options.length > ONE_COLUMN_MAX ? 'wall__nominees wall__nominees--three' : 'wall__nominees'}>
          {poll.options.map((option, index) => (
            <li key={`${index}-${option.label}`}>{option.label}</li>
          ))}
        </ul>
        <p className="scene__foot">
          <span>{where}</span>
          <span>{votes} so far, winner revealed here</span>
        </p>
      </section>
    );
  }
  const top = Math.max(0, ...poll.options.map((option) => option.votes ?? 0));
  return (
    <section className="scene" aria-live="polite">
      <Question text={poll.question} />
      <Ornament />
      <ol className={poll.options.length > ONE_COLUMN_MAX ? 'wall__options wall__options--split' : 'wall__options'}>
        {poll.options.map((option, index) => {
          const count = option.votes ?? 0;
          const share = percent(count, poll.total);
          const leading = poll.total > 0 && count === top;
          return (
            <li
              key={`${index}-${option.label}`}
              className={leading ? 'wall__option wall__option--leading' : 'wall__option'}
            >
              <span className="wall__option-label">{option.label}</span>
              <span className="wall__option-share">{share}%</span>
              <span className="wall__option-bar" aria-hidden="true">
                <span className="wall__option-fill" style={{ transform: `scaleX(${share / 100})` }} />
              </span>
            </li>
          );
        })}
      </ol>
      <p className="scene__foot">
        <span>{where}</span>
        <span>{votes}</span>
      </p>
    </section>
  );
}

function TopQuestions({ questions, hubUrl }: { questions: WallQuestion[]; hubUrl: string }) {
  const [first, ...rest] = questions;
  const votes = (count: number) => `${count} ${count === 1 ? 'vote' : 'votes'}`;
  return (
    <section className="scene" aria-live="polite">
      {first ? (
        <>
          <Question text={first.body} />
          <p className="wall__asked">{votes(first.votes)}</p>
          <Ornament />
          <ol className="wall__questions" start={2}>
            {rest.map((question, index) => (
              <li key={`${index}-${question.body}`}>
                <span>{question.body}</span>
                <span className="wall__asked">{votes(question.votes)}</span>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <>
          <Question text="Ask the host anything" />
          <Ornament />
          <p className="scene__note">Questions appear here once the host approves them.</p>
        </>
      )}
      <p className="scene__foot">
        <span>Ask and vote on your phone at {shortUrl(hubUrl)}</span>
      </p>
    </section>
  );
}

const LETTERS = ['A', 'B', 'C', 'D'];

function QuizWall({ quiz, hubUrl }: { quiz: WallQuiz; hubUrl: string }) {
  if (quiz.kind === 'finished') {
    const [winner, ...rest] = quiz.leaderboard;
    return (
      <section className="scene" aria-live="polite">
        {winner ? (
          <>
            <h2 className="wall__champion">
              <FitText className="write-in" text={winner.name} aspect={5} maxLines={2} foil />
            </h2>
            <p className="wall__champion-score">Wins the quiz with {winner.score.toLocaleString('en-PH')} points</p>
            <Ornament />
            <ol className="wall__board" start={2}>
              {rest.map((row) => (
                <li key={`${row.rank}-${row.name}`}>
                  <span className="wall__board-rank">{ordinal(row.rank)}</span>
                  <span className="wall__board-name">{row.name}</span>
                  <span className="tabular">{row.score.toLocaleString('en-PH')}</span>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <>
            <Question text={quiz.title} />
            <Ornament />
            <p className="scene__note">Nobody answered this time.</p>
          </>
        )}
        <p className="scene__foot">
          <span>{winner ? quiz.title : ''}</span>
        </p>
      </section>
    );
  }

  const revealed = quiz.phase === 'reveal';
  const totalAnswers = quiz.counts?.reduce((sum, count) => sum + count, 0) ?? 0;
  return (
    <section className="scene" aria-live="polite">
      <Question text={quiz.prompt} />
      {!revealed && quiz.secondsLeft !== null ? <QuizTimer key={quiz.index} seconds={quiz.secondsLeft} /> : <Ornament />}
      <ol className={revealed ? 'wall__choices wall__choices--revealed' : 'wall__choices'}>
        {quiz.choices.map((choice, index) => {
          const isCorrect = revealed && quiz.correctIndex === index;
          const count = quiz.counts?.[index] ?? 0;
          const share = totalAnswers === 0 ? 0 : count / totalAnswers;
          return (
            <li key={index} className={isCorrect ? 'wall__choice wall__choice--correct' : 'wall__choice'}>
              <span className="wall__choice-letter">
                <span>{LETTERS[index]}</span>
              </span>
              <span className="wall__choice-text">{choice}</span>
              {revealed ? (
                <span className="wall__choice-count tabular">
                  {isCorrect ? <Check aria-label="Correct answer" /> : null}
                  {count}
                </span>
              ) : null}
              {revealed ? (
                <span className="wall__choice-fill" aria-hidden="true" style={{ transform: `scaleX(${share})` }} />
              ) : null}
            </li>
          );
        })}
      </ol>
      <p className="scene__foot">
        <span>
          Question {quiz.index + 1} of {quiz.total}
          {revealed ? '' : `, play on your phone at ${shortUrl(hubUrl)}`}
        </span>
        <span>
          {quiz.answers} {quiz.answers === 1 ? 'answer' : 'answers'}
        </span>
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
  const canSelfCheckIn = event.status === 'open' && event.selfCheckinEnabled;
  // Opened without the host's link, the wall has no code, so it points to the printed sign.
  const canShowQr = canSelfCheckIn && (!event.checkinLocked || checkInCode !== null);
  const qrUrl = canShowQr ? checkInUrl(window.location.origin, event.slug, checkInCode) : null;
  const arrivals = data.data.arrivals;
  const newest = arrivals[0] ?? null;
  const wall = data.data.wall;
  const raffleOnScreen = wall.mode === 'raffle' && raffle !== undefined;
  const onTitle = wall.mode === 'welcome' || (wall.mode === 'raffle' && !raffleOnScreen);
  // Reveals and full-card scenes need the corner the check-in code stands in.
  const fullCard =
    raffleOnScreen ||
    (wall.mode === 'poll' && wall.poll.kind === 'award' && wall.poll.revealedAt !== null) ||
    (wall.mode === 'extra' && isFullScreenExtra(wall.extra));

  return (
    <StageSet theme={event.theme} card={onTitle ? 'title' : 'wide'}>
      {onTitle ? null : (
        <h1 className="wall__plate">
          {logo ? <img src={logo} alt="" /> : null}
          <span>{event.name}</span>
        </h1>
      )}
      {raffle ? raffle(raffleOnScreen) : null}
      {raffleOnScreen ? null : (
        <main
          key={wallSceneKey(wall)}
          className={`wall__scene scene-enter scene-enter--room${qrUrl && !fullCard ? ' wall__scene--with-code' : ''}`}
        >
          {onTitle ? (
            <>
              <TitleCard event={event} logo={logo} latest={arrivals.map((arrival) => arrival.firstName)} qrUrl={qrUrl} />
              <ArrivalSpotlight
                newestKey={newest ? `${newest.checkedInAt}-${newest.firstName}` : null}
                firstName={newest?.firstName ?? ''}
              />
            </>
          ) : null}
          {wall.mode === 'poll' ? <PollResults poll={wall.poll} hubUrl={hubUrl} /> : null}
          {wall.mode === 'questions' ? <TopQuestions questions={wall.questions} hubUrl={hubUrl} /> : null}
          {wall.mode === 'quiz' ? <QuizWall quiz={wall.quiz} hubUrl={hubUrl} /> : null}
          {wall.mode === 'extra' ? (
            <WallExtraView extra={wall.extra} eventId={eventId} slug={slug} hubUrl={hubUrl} />
          ) : null}
          {!onTitle && !fullCard && qrUrl ? (
            <aside className="wall__join">
              <p>
                <span>Scan to check in</span>
                <span className="wall__join-count">
                  {event.checkedInCount} {event.checkedInCount === 1 ? 'guest is' : 'guests are'} here
                </span>
              </p>
              <span className="wall__code">
                <QrImage value={qrUrl} size={280} label="QR code to the check-in page" />
              </span>
            </aside>
          ) : null}
        </main>
      )}
    </StageSet>
  );
}
