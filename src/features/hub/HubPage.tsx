import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Check } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import { getHubBingo, getHubExtras } from '../../api/extras';
import { castVote, getHubQuiz, getHubState, type HubPoll } from '../../api/hub';
import { useResource } from '../../hooks/useResource';
import { useWallPing } from '../../hooks/useWallPing';
import { ticketPath } from '../../lib/tickets';
import { PublicMessage, PublicShell } from '../checkin/PublicShell';
import { forgetTicket, rememberedTicket } from '../checkin/rememberedTicket';
import { usePublicEvent } from '../checkin/usePublicEvent';
import { BingoCard } from './BingoCard';
import { CertificateDownload, PhotoShare, SeatAndTeam, SurveyForm } from './ExtrasSections';
import { QnaSection } from './QnaSection';
import { QuizCard } from './QuizCard';
import './HubPage.css';

const PINGS = ['poll', 'wall_mode', 'qna', 'quiz', 'bingo', 'teams', 'photos'];
/** Pings are the fast path; this covers missed messages. */
const RESYNC_MS = 30_000;
/** A timed quiz question can't wait 30 seconds for a missed ping. */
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
    // A ticket removed from the guest list is useless on this phone; drop it.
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

  const loadExtras = useCallback(async () => (token ? getHubExtras(slug, token) : null), [slug, token]);
  const extras = useResource(loadExtras);
  const reloadExtras = extras.reload;
  const loadBingo = useCallback(async () => (token ? getHubBingo(slug, token) : null), [slug, token]);
  const bingo = useResource(loadBingo);
  const reloadBingo = bingo.reload;
  const bingoLive = bingo.data?.status === 'live';

  useWallPing(slug, PINGS, (kinds) => {
    if (kinds.has('quiz')) void reloadQuiz();
    if (kinds.has('bingo')) void reloadBingo();
    if (kinds.has('teams') || kinds.has('photos')) void reloadExtras();
    if (kinds.has('poll') || kinds.has('wall_mode') || kinds.has('qna')) void reload();
  });
  useEffect(() => {
    const timer = setInterval(() => {
      void reload();
      void reloadExtras();
      void reloadBingo();
    }, RESYNC_MS);
    return () => clearInterval(timer);
  }, [reload, reloadExtras, reloadBingo]);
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
  // A phone that was locked missed every ping; catch up as soon as it's looked at again.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      void reload();
      void reloadQuiz();
      void reloadExtras();
      void reloadBingo();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload, reloadQuiz, reloadExtras, reloadBingo]);

  if (event.data === null) {
    if (event.status === 'loading') return <PublicMessage title="Loading…" />;
    return (
      <PublicMessage title={event.error ? 'Couldn’t load this event' : 'Event not found'}>
        <p>{event.error ?? 'This link isn’t active. Check the link or ask the organiser.'}</p>
      </PublicMessage>
    );
  }
  const current = event.data;
  const checkInLink = (
    <Link className="ev-btn" to={`/e/${slug}`}>
      Go to check-in
    </Link>
  );

  function body() {
    if (!token) {
      return (
        <section className="public__panel">
          <h2>Check in to join in</h2>
          <p>Polls and activities open here once you’re checked in on this phone. Scan the event QR code at the entrance, or open the ticket link you were sent.</p>
          {checkInLink}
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
          <p>Scan the event QR code at the entrance with this phone. Polls show up here as soon as you’re in.</p>
          {checkInLink}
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
    const nothingOpen =
      state.polls.length === 0 &&
      state.qna.status === 'off' &&
      !quiz.data &&
      !bingo.data &&
      more?.photos.status !== 'open' &&
      !more?.survey;
    return (
      <>
        <p className="hub__greeting">Hi {state.firstName}. Anything the host opens appears here.</p>
        {more ? <SeatAndTeam extras={more} /> : null}
        {bingo.data ? (
          <BingoCard bingo={bingo.data} slug={slug} token={token} onClaimed={() => void reloadBingo()} />
        ) : null}
        {quiz.data ? (
          <QuizCard quiz={quiz.data} slug={slug} token={token} onAnswered={() => void reloadQuiz()} />
        ) : null}
        {state.polls.map((poll) => (
          <PollCard key={poll.id} poll={poll} slug={slug} token={token} onVoted={() => void reload()} />
        ))}
        {state.qna.status !== 'off' ? (
          <QnaSection qna={state.qna} slug={slug} token={token} onChanged={() => void reload()} />
        ) : null}
        {more && more.photos.status === 'open' ? (
          <PhotoShare extras={more} slug={slug} token={token} onChanged={() => void reloadExtras()} />
        ) : null}
        {more?.survey ? <SurveyForm survey={more.survey} slug={slug} token={token} onSaved={() => void reloadExtras()} /> : null}
        {more ? <CertificateDownload extras={more} /> : null}
        {nothingOpen ? (
          <section className="public__panel" aria-live="polite">
            <h2>Nothing open right now</h2>
            <p>Keep this page open. Polls and questions show up here as soon as the host starts them.</p>
          </section>
        ) : null}
      </>
    );
  }

  return (
    <PublicShell event={current}>
      {body()}
      {token ? (
        <Link className="public__link-button" to={ticketPath(slug, token)}>
          Show my ticket
        </Link>
      ) : null}
    </PublicShell>
  );
}
