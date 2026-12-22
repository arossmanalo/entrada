import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { getWallState, type WallPoll, type WallQuestion, type WallQuiz } from '../../api/hub';
import { getPublicEvent, getRecentArrivals } from '../../api/public';
import { assetUrl } from '../../api/storage';
import { QrImage } from '../../components/QrImage';
import { useResource } from '../../hooks/useResource';
import { QUICK_GAP_MS, useWallPing } from '../../hooks/useWallPing';
import { checkInUrl } from '../../lib/checkInLink';
import { eventNumber } from '../../lib/eventNumber';
import { ordinal } from '../../lib/ordinal';
import { shortUrl } from '../../lib/shortUrl';
import { resolveAnimation } from '../../lib/raffle/animationChoice';
import { percent } from '../../lib/stats';
import { PublicMessage } from '../checkin/PublicShell';
import { RevealPlayer } from '../raffle/RevealPlayer';
import { WinnerCard } from '../raffle/WinnerCard';
import { SceneSwitch } from '../stage/SceneSwitch';
import { ScriptFigure } from '../stage/script/ScriptFigure';
import { GoldWord } from '../stage/script/GoldWord';
import { useStageDesign } from '../stage/stageLight';
import { StageSet } from '../stage/StageSet';
import { ArrivalSpotlight } from './ArrivalSpotlight';
import { Question } from './Question';
import { QuizTimer } from './QuizTimer';
import { TitleCard } from './TitleCard';
import { TriviaWall } from './TriviaWall';
import { WallExtraView } from './WallExtras';
import { wallSceneKey, wallView } from './wallScene';
import './WallPage.css';

/** Only the newest is greeted; the rest cover a burst of arrivals between resyncs. */
const SHOWN = 10;
/** More answers than this are set closer together so they all fit beside the sun. */
const ROOMY_MAX = 4;
/** An answer longer than this needs smaller type to keep to its row. */
const LONG_CHOICE = 60;
const PINGS = ['check_in', 'poll', 'poll_vote', 'wall_mode', 'qna', 'quiz', 'quiz_answer', 'bingo', 'teams', 'pick', 'timer', 'photos'];
/** The room is watching for who pressed first, so these don't wait to be gathered up. */
const TRIVIA_PINGS = ['trivia'];
/** The ping is the fast path; this resync covers missed messages and reconnects. */
const RESYNC_MS = 30_000;

/** Plays once per reveal (the parent keys it by the reveal time) and stays up with the winner. */
function AwardReveal({ poll }: { poll: WallPoll }) {
  const [animation] = useState(() => resolveAnimation(poll.revealAnimation, null, Math.random));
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
      <RevealPlayer
        animation={animation}
        winner={winner}
        names={poll.options.map((option) => option.label)}
        prizeName={poll.question}
      />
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
        <ul className={poll.options.length > ROOMY_MAX ? 'wall__nominees wall__nominees--close' : 'wall__nominees'}>
          {poll.options.map((option, index) => (
            <li key={`${index}-${option.label}`}>{option.label}</li>
          ))}
        </ul>
        <p className="scene__foot">
          <span>{where}</span>
          <span>{votes} so far, winner revealed here</span>
        </p>
        <ScriptFigure text={`${poll.total}`} word={poll.total === 1 ? 'vote' : 'votes'} />
      </section>
    );
  }
  const top = Math.max(0, ...poll.options.map((option) => option.votes ?? 0));
  return (
    <section className="scene" aria-live="polite">
      <Question text={poll.question} />
      <ol className={poll.options.length > ROOMY_MAX ? 'wall__options wall__options--close' : 'wall__options'}>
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
      <ScriptFigure text={`${poll.total}`} word={poll.total === 1 ? 'vote' : 'votes'} />
    </section>
  );
}

function TopQuestions({ questions, hubUrl }: { questions: WallQuestion[]; hubUrl: string }) {
  const [first, ...rest] = questions;
  const votes = (count: number) => `${count} ${count === 1 ? 'vote' : 'votes'}`;
  const design = useStageDesign();
  return (
    <section className="scene" aria-live="polite">
      {first ? (
        <>
          <Question text={first.body} />
          <p className="wall__asked">{votes(first.votes)}</p>
          <ol className="wall__questions" start={2}>
            {rest.map((question, index) => (
              <li key={`${index}-${question.body}`}>
                <span>{question.body}</span>
                <span className="wall__asked">{votes(question.votes)}</span>
              </li>
            ))}
          </ol>
          <ScriptFigure text={`${first.votes}`} word={first.votes === 1 ? 'vote' : 'votes'} />
        </>
      ) : (
        <>
          {design === 'gold-script' ? <GoldWord text="ask away" className="scene__flourish" /> : null}
          <Question text="Ask the host anything" />
          <p className="scene__note scene__note--beside">Questions appear here once the host approves them.</p>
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
            <Question text={winner.name} />
            <p className="wall__asked">Wins the quiz with {winner.score.toLocaleString('en-PH')} points</p>
            <ol className="wall__board" start={2}>
              {rest.map((row) => (
                <li key={`${row.rank}-${row.name}`}>
                  <span className="wall__board-rank">{ordinal(row.rank)}</span>
                  <span className="wall__board-name">{row.name}</span>
                  <span className="tabular">{row.score.toLocaleString('en-PH')}</span>
                </li>
              ))}
            </ol>
            <ScriptFigure text="1" word="first" />
          </>
        ) : (
          <>
            <Question text={quiz.title} />
            <p className="scene__note scene__note--beside">Nobody answered this time.</p>
          </>
        )}
        <p className="scene__foot">
          <span>{winner ? quiz.title : ''}</span>
        </p>
      </section>
    );
  }

  const revealed = quiz.phase === 'reveal';
  const long = quiz.choices.some((choice) => choice.length > LONG_CHOICE);
  const totalAnswers = quiz.counts?.reduce((sum, count) => sum + count, 0) ?? 0;
  return (
    <section className="scene" aria-live="polite">
      <Question text={quiz.prompt} />
      <ol
        key={quiz.index}
        className={['wall__choices arrive', revealed && 'wall__choices--revealed', long && 'wall__choices--long']
          .filter(Boolean)
          .join(' ')}
      >
        {quiz.choices.map((choice, index) => {
          const isCorrect = revealed && quiz.correctIndex === index;
          const count = quiz.counts?.[index] ?? 0;
          const share = totalAnswers === 0 ? 0 : count / totalAnswers;
          return (
            <li key={index} className={isCorrect ? 'wall__choice wall__choice--correct' : 'wall__choice'}>
              <span className="wall__choice-letter">{LETTERS[index]}</span>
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
      {!revealed && quiz.secondsLeft !== null ? <QuizTimer key={`time-${quiz.index}`} seconds={quiz.secondsLeft} /> : null}
      {revealed && quiz.correctIndex !== null ? (
        <ScriptFigure text={LETTERS[quiz.correctIndex] ?? ''} word="correct" />
      ) : null}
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
  useWallPing(slug, TRIVIA_PINGS, () => void reload(), QUICK_GAP_MS);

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
  const newest = data.data.arrivals[0] ?? null;
  const wall = data.data.wall;
  const raffleOnScreen = wall.mode === 'raffle' && raffle !== undefined;
  const number = eventNumber(event.name);
  const onTitle = !raffleOnScreen && (wall.mode === 'welcome' || wall.mode === 'raffle');
  const view = wallView(wall, raffleOnScreen, number !== null);
  // Beside the sun there is a corner free for latecomers to check in from.
  const showJoin = view === 'side' && qrUrl !== null;

  return (
    <StageSet theme={event.theme} view={view} digits={number}>
      {onTitle ? null : <h1 className="visually-hidden">{event.name}</h1>}
      {raffle ? raffle(raffleOnScreen) : null}
      <SceneSwitch sceneKey={raffleOnScreen ? 'raffle' : wallSceneKey(wall)}>
        {raffleOnScreen ? null : (
          <main className={`wall__scene wall__scene--${view}${showJoin ? ' wall__scene--with-code' : ''}`}>
            {onTitle ? (
              <>
                <TitleCard
                  event={event}
                  logo={logo}
                  hasNumber={number !== null}
                  line={event.theme.line}
                  qrUrl={qrUrl}
                />
                <ArrivalSpotlight
                  newestKey={newest ? `${newest.checkedInAt}-${newest.firstName}` : null}
                  firstName={newest?.firstName ?? ''}
                />
              </>
            ) : null}
            {wall.mode === 'poll' ? <PollResults poll={wall.poll} hubUrl={hubUrl} /> : null}
            {wall.mode === 'questions' ? <TopQuestions questions={wall.questions} hubUrl={hubUrl} /> : null}
            {wall.mode === 'quiz' ? <QuizWall quiz={wall.quiz} hubUrl={hubUrl} /> : null}
            {wall.mode === 'trivia' ? <TriviaWall trivia={wall.trivia} hubUrl={hubUrl} /> : null}
            {wall.mode === 'extra' ? (
              <WallExtraView extra={wall.extra} eventId={eventId} slug={slug} hubUrl={hubUrl} />
            ) : null}
            {showJoin ? (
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
      </SceneSwitch>
    </StageSet>
  );
}
