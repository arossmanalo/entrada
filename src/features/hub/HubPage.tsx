import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { Check } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import { getHubBingo, getHubExtras } from '../../api/extras';
import { castVote, getHubQuiz, getHubState, getWallState, type HubPoll } from '../../api/hub';
import { getHubTrivia } from '../../api/trivia';
import { useResource } from '../../hooks/useResource';
import { QUICK_GAP_MS, useWallPing } from '../../hooks/useWallPing';
import { PublicMessage, PublicShell } from '../checkin/PublicShell';
import { forgetTicket, rememberedTicket } from '../checkin/rememberedTicket';
import { usePublicEvent } from '../checkin/usePublicEvent';
import { wallSceneKey } from '../wall/wallScene';
import { BingoCard } from './BingoCard';
import { CertificateDownload, PhotoShare, SeatAndTeam, SurveyForm } from './ExtrasSections';
import { QnaSection } from './QnaSection';
import { QuizCard } from './QuizCard';
import { TriviaCard } from './TriviaCard';
import './HubPage.css';

const PINGS = ['poll', 'wall_mode', 'qna', 'quiz', 'bingo', 'teams', 'photos', 'pick', 'timer'];
/** Pressing first is a race, so the button can't wait for other pings to gather. */
const TRIVIA_PINGS = ['trivia'];
/** Pings are the fast path; this covers missed messages. */
const RESYNC_MS = 30_000;
/** A timed quiz question or an open trivia button can't wait 30 seconds for a missed ping. */
const QUIZ_RESYNC_MS = 8_000;

function PollCard({ poll, slug, token, onVoted }: { poll: HubPoll; slug: string; token: string; onVoted: () => void }) {
  const [sending, setSending] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const chosen = picked ?? poll.myOptionId;

  async function vote(optionId: string) {
    if (sending || optionId === chosen) return;
    setSending(optionId);
    setError(null);
    try {
      await castVote(slug, token, optionId);
      setPicked(optionId);
      onVoted();
    } catch (voteError: unknown) {
      setError(errorMessage(voteError));
    } finally {
      setSending(null);
    }
  }

  return (
    <section className="public__panel hub-poll" aria-labelledby={`poll-${poll.id}`}>
      {poll.kind === 'award' ? <p className="hub-quiz__step">Award · your vote is secret</p> : null}
      <h2 id={`poll-${poll.id}`}>{poll.question}</h2>
      <div className="hub-poll__options" role="group" aria-label="Answers">
        {poll.options.map((option) => {
          const isChosen = option.id === chosen;
          return (
            <button
              key={option.id}
              className={isChosen ? 'hub-poll__option hub-poll__option--chosen' : 'hub-poll__option'}
              type="button"
              aria-pressed={isChosen}
              disabled={sending !== null}
              onClick={() => void vote(option.id)}
            >
              <span>{option.label}</span>
              {isChosen ? <Check size={20} aria-hidden="true" /> : null}
              {sending === option.id ? <span className="hub-poll__sending">Sending…</span> : null}
            </button>
          );
        })}
      </div>
      {error ? (
        <p className="ev-alert" role="alert">
          {error}
        </p>
      ) : (
        <p className="ev-muted">
          {chosen
            ? 'Your vote is in. Tap another to change it while voting is open.'
            : poll.kind === 'award'
              ? 'Tap who gets your vote. The winner is revealed on the big screen.'
              : 'Tap your answer.'}
        </p>
      )}
    </section>
  );
}

/** The guest's own page during the event: whatever the host has opened for them to join. */
export function HubPage() {
  const { slug = '' } = useParams();
  const event = usePublicEvent(slug);
  const [savedToken] = useState(() => rememberedTicket(slug));
  const load = useCallback(async () => {
    if (!savedToken) return null;
    const result = await getHubState(slug, savedToken);
    // A guest removed from the list leaves this phone with a useless token; drop it.
    if (result.kind === 'unknown-ticket') forgetTicket(slug);
    return result;
  }, [slug, savedToken]);
  const hub = useResource(load);
  const token = hub.data?.kind === 'unknown-ticket' ? null : savedToken;
  const { reload } = hub;

  const loadQuiz = useCallback(async () => (token ? getHubQuiz(slug, token) : null), [slug, token]);
  const quiz = useResource(loadQuiz);
  const reloadQuiz = quiz.reload;
  const quizLive = quiz.data?.kind === 'live';

  const loadTrivia = useCallback(async () => (token ? getHubTrivia(slug, token) : null), [slug, token]);
  const trivia = useResource(loadTrivia);
  const reloadTrivia = trivia.reload;

  const loadExtras = useCallback(async () => (token ? getHubExtras(slug, token) : null), [slug, token]);
  const extras = useResource(loadExtras);
  const reloadExtras = extras.reload;
  const loadBingo = useCallback(async () => (token ? getHubBingo(slug, token) : null), [slug, token]);
  const bingo = useResource(loadBingo);
  const reloadBingo = bingo.reload;
  const bingoLive = bingo.data?.status === 'live';
  // What the main screen shows decides what this page leads with.
  const loadScreen = useCallback(() => getWallState(slug), [slug]);
  const screen = useResource(loadScreen);
  const reloadScreen = screen.reload;
  const triviaOnScreen = screen.data?.mode === 'trivia';

  useWallPing(slug, PINGS, (kinds) => {
    if (kinds.has('quiz')) void reloadQuiz();
    if (kinds.has('bingo')) void reloadBingo();
    if (kinds.has('teams') || kinds.has('photos')) void reloadExtras();
    if (kinds.has('poll') || kinds.has('wall_mode') || kinds.has('qna')) void reload();
    if (kinds.has('wall_mode') || kinds.has('poll') || kinds.has('pick') || kinds.has('timer')) void reloadScreen();
  });
  useWallPing(slug, TRIVIA_PINGS, () => void reloadTrivia(), QUICK_GAP_MS);
  useEffect(() => {
    const timer = setInterval(() => {
      void reload();
      void reloadExtras();
      void reloadBingo();
      void reloadScreen();
    }, RESYNC_MS);
    return () => clearInterval(timer);
  }, [reload, reloadExtras, reloadBingo, reloadScreen]);
  useEffect(() => {
    if (!bingoLive) return;
    const timer = setInterval(() => void reloadBingo(), QUIZ_RESYNC_MS);
    return () => clearInterval(timer);
  }, [bingoLive, reloadBingo]);
  useEffect(() => {
    if (!quizLive) return;
    const timer = setInterval(() => void reloadQuiz(), QUIZ_RESYNC_MS);
    return () => clearInterval(timer);
  }, [quizLive, reloadQuiz]);
  // From the moment the screen turns to it, so a phone that missed the start still gets the button.
  useEffect(() => {
    if (!triviaOnScreen) return;
    void reloadTrivia();
    const timer = setInterval(() => void reloadTrivia(), QUIZ_RESYNC_MS);
    return () => clearInterval(timer);
  }, [triviaOnScreen, reloadTrivia]);
  // A phone that was locked missed every ping; catch up as soon as it's looked at again.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      void reload();
      void reloadQuiz();
      void reloadTrivia();
      void reloadExtras();
      void reloadBingo();
      void reloadScreen();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload, reloadQuiz, reloadTrivia, reloadExtras, reloadBingo, reloadScreen]);

  if (event.data === null) {
    if (event.status === 'loading') return <PublicMessage title="Loading…" />;
    return (
      <PublicMessage title={event.error ? 'Couldn’t load this event' : 'Event not found'}>
        <p>{event.error ?? 'This link isn’t active. Check the link or ask the organiser.'}</p>
      </PublicMessage>
    );
  }
  const current = event.data;

  function body() {
    if (!token) {
      return (
        <section className="public__panel">
          <h2>Check in to join in</h2>
          <p>Polls and activities open here once you’re checked in on this phone. Scan the event QR code at the entrance to check in.</p>
        </section>
      );
    }
    if (hub.data === null) {
      if (hub.error) {
        return (
          <section className="public__panel">
            <h2>Couldn’t load your activities</h2>
            <p className="ev-alert" role="alert">
              {hub.error}
            </p>
            <button className="ev-btn" type="button" onClick={() => void reload()}>
              Try again
            </button>
          </section>
        );
      }
      return <p>Loading…</p>;
    }
    if (hub.data.kind === 'unavailable') {
      return (
        <section className="public__panel">
          <h2>Nothing here yet</h2>
          <p>The organiser hasn’t switched on activities for this event.</p>
        </section>
      );
    }
    if (hub.data.kind === 'unknown-ticket') return null;

    const { state } = hub.data;
    if (!state.checkedIn) {
      return (
        <section className="public__panel">
          <h2>Hi {state.firstName}, check in first</h2>
          <p>Your check-in was undone. Ask the host at the entrance to check you in again. Polls show up here as soon as you’re in.</p>
        </section>
      );
    }
    const more = extras.data;
    if (state.eventStatus === 'closed') {
      return (
        <>
          <section className="public__panel">
            <h2>Thanks for coming, {state.firstName}</h2>
            <p>The event has ended.</p>
          </section>
          {more?.survey ? <SurveyForm survey={more.survey} slug={slug} token={token} onSaved={() => void reloadExtras()} /> : null}
          {more ? <CertificateDownload extras={more} /> : null}
        </>
      );
    }
    const wall = screen.data ?? { mode: 'welcome' as const };
    const watch = (title: string, text: string) => (
      <section className="public__panel hub-watch" aria-live="polite">
        <h2>{title}</h2>
        <p>{text}</p>
      </section>
    );

    /** The part of this page that matches what the main screen is showing right now. */
    function onScreen() {
      if (!token) return null;
      switch (wall.mode) {
        case 'poll': {
          const poll = state.polls.find(
            (open) => wall.mode === 'poll' && open.question === wall.poll.question && open.kind === wall.poll.kind,
          );
          return poll ? (
            <PollCard key={poll.id} poll={poll} slug={slug} token={token} onVoted={() => void reload()} />
          ) : (
            watch('Results are on the main screen', 'Voting on this one has closed. Look up to see how it went.')
          );
        }
        case 'questions':
          return state.qna.status !== 'off' ? (
            <QnaSection qna={state.qna} slug={slug} token={token} onChanged={() => void reload()} />
          ) : (
            watch('Questions are on the main screen', 'Look up to see the top questions.')
          );
        case 'quiz':
          return quiz.data ? (
            <QuizCard quiz={quiz.data} slug={slug} token={token} onAnswered={() => void reloadQuiz()} />
          ) : (
            watch('The quiz is on the main screen', 'Look up for the questions.')
          );
        case 'trivia':
          return trivia.data ? (
            <TriviaCard trivia={trivia.data} slug={slug} token={token} onChanged={reloadTrivia} />
          ) : (
            watch('Trivia is on the main screen', 'Look up for the questions.')
          );
        case 'extra':
          if (wall.extra.mode === 'bingo' && bingo.data) {
            return <BingoCard bingo={bingo.data} slug={slug} token={token} onClaimed={() => void reloadBingo()} />;
          }
          if (wall.extra.mode === 'photos' && more?.photos.status === 'open') {
            return <PhotoShare extras={more} slug={slug} token={token} onChanged={() => void reloadExtras()} />;
          }
          if (wall.extra.mode === 'teams') return watch('The teams are on the main screen', 'Look up to see who is on which team.');
          if (wall.extra.mode === 'timer') return watch('Watch the main screen', 'The countdown is running there.');
          return watch('Watch the main screen', 'The host is picking someone now.');
        case 'raffle':
          return watch('The raffle is on', 'Watch the main screen: winners are announced there.');
        case 'welcome':
          return watch(`Welcome, ${state.firstName}`, 'Watch the main screen. When the host starts a poll, the quiz or a game, it appears here.');
      }
    }

    const scene = onScreen();
    const photosOnScreen = wall.mode === 'extra' && wall.extra.mode === 'photos';
    // One full-height card per activity, like a story: what's on screen now first.
    return (
      <div className="hub-story">
        {/* The welcome card already greets the guest by name. */}
        {wall.mode !== 'welcome' ? <p className="hub__greeting">You’re checked in, {state.firstName}.</p> : null}
        {/* Follows the main screen: each new activity eases in rather than swapping in place.
            Trivia moves on by itself, so a phone mid-answer isn't started over. */}
        {scene ? (
          <div key={wall.mode === 'trivia' ? 'trivia' : wallSceneKey(wall)} className="hub-story__now scene-enter">
            {scene}
          </div>
        ) : null}
        {more ? <SeatAndTeam extras={more} /> : null}
        {more && more.photos.status === 'open' && !photosOnScreen ? (
          <PhotoShare extras={more} slug={slug} token={token} onChanged={() => void reloadExtras()} />
        ) : null}
        {more?.survey ? <SurveyForm survey={more.survey} slug={slug} token={token} onSaved={() => void reloadExtras()} /> : null}
        {more ? <CertificateDownload extras={more} /> : null}
      </div>
    );
  }

  return (
    <PublicShell event={current}>
      {body()}
    </PublicShell>
  );
}
