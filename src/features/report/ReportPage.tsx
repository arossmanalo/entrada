import { useCallback, useMemo } from 'react';
import { useParams } from 'react-router';
import { Printer } from 'lucide-react';
import { useResource } from '../../hooks/useResource';
import { ordinal } from '../../lib/ordinal';
import { bucketArrivals, bucketMinutesFor, countByGroup, percent } from '../../lib/stats';
import { formatClock, formatEventDate } from '../../lib/time';
import { ArrivalsChart } from '../dashboard/ArrivalsChart';
import { loadReport, type VoteResult } from './reportData';
import './ReportPage.css';

function VoteTable({ result, secret }: { result: VoteResult; secret?: boolean }) {
  const top = Math.max(0, ...result.options.map((option) => option.votes));
  return (
    <table className="table report__table">
      <caption>
        {result.question} · {result.total} {result.total === 1 ? 'vote' : 'votes'}
      </caption>
      <tbody>
        {result.options.map((option, index) => (
          <tr key={index}>
            <td>
              {option.label}
              {secret && option.votes === top && top > 0 ? <strong> · winner</strong> : null}
            </td>
            <td className="num tabular">
              {option.votes} · {percent(option.votes, result.total)}%
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A printable summary of the whole event, for the organiser's records. */
export function ReportPage() {
  const { eventId = '' } = useParams();
  const load = useCallback(() => loadReport(eventId), [eventId]);
  const data = useResource(load);

  const stats = useMemo(() => {
    if (!data.data) return null;
    const { guests } = data.data;
    const times = guests.flatMap((guest) => (guest.checkedInAt ? [guest.checkedInAt] : []));
    const minutes = bucketMinutesFor(times);
    return {
      total: guests.length,
      checkedIn: times.length,
      walkIns: guests.filter((guest) => guest.source !== 'imported' && guest.checkedInAt).length,
      first: [...times].sort()[0] ?? null,
      last: [...times].sort().at(-1) ?? null,
      minutes,
      buckets: bucketArrivals(times, minutes),
      groups: countByGroup(guests).filter((group) => group.total > 0),
    };
  }, [data.data]);

  if (!data.data || !stats) {
    return (
      <main className="report">
        {data.error ? (
          <div className="notice notice--error" role="alert">
            <p>Couldn’t build the report. {data.error}</p>
            <button className="btn btn--small" type="button" onClick={() => void data.reload()}>
              Try again
            </button>
          </div>
        ) : (
          <p className="muted">Building the report…</p>
        )}
      </main>
    );
  }

  const report = data.data;
  const { event } = report;
  return (
    <main className="report">
      <div className="report__toolbar">
        <button className="btn btn--primary" type="button" onClick={() => window.print()}>
          <Printer size={16} aria-hidden="true" /> Print or save as PDF
        </button>
      </div>

      <header className="report__head">
        <p className="report__kicker">Event report</p>
        <h1>{event.name}</h1>
        <p className="muted">
          {formatEventDate(event.startsAt, event.timezone)}
          {event.venue ? ` · ${event.venue}` : ''}
        </p>
      </header>

      <section className="report__section">
        <h2>Attendance</h2>
        <dl className="report__figures">
          <div>
            <dt>Checked in</dt>
            <dd className="tabular">
              {stats.checkedIn} of {stats.total} ({percent(stats.checkedIn, stats.total)}%)
            </dd>
          </div>
          <div>
            <dt>Walk-ins and self sign-ups</dt>
            <dd className="tabular">{stats.walkIns}</dd>
          </div>
          <div>
            <dt>First and last arrival</dt>
            <dd className="tabular">
              {stats.first && stats.last
                ? `${formatClock(stats.first, event.timezone)} – ${formatClock(stats.last, event.timezone)}`
                : 'Nobody checked in'}
            </dd>
          </div>
        </dl>
        {stats.checkedIn > 0 ? <ArrivalsChart buckets={stats.buckets} minutes={stats.minutes} timeZone={event.timezone} /> : null}
        {stats.groups.length > 1 ? (
          <table className="table report__table">
            <caption>By group</caption>
            <thead>
              <tr>
                <th>Group</th>
                <th className="num">Checked in</th>
              </tr>
            </thead>
            <tbody>
              {stats.groups.map((group) => (
                <tr key={group.group}>
                  <td>{group.group}</td>
                  <td className="num tabular">
                    {group.checkedIn} of {group.total}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </section>

      {report.winners.length > 0 ? (
        <section className="report__section">
          <h2>Raffle winners</h2>
          <table className="table report__table">
            <thead>
              <tr>
                <th>Prize</th>
                <th>Winner</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {report.winners.map((winner, index) => (
                <tr key={index}>
                  <td>{winner.prize}</td>
                  <td>{winner.name}</td>
                  <td>{winner.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {report.awards.length > 0 ? (
        <section className="report__section">
          <h2>Awards</h2>
          {report.awards.map((award, index) => (
            <VoteTable key={index} result={award} secret />
          ))}
        </section>
      ) : null}

      {report.quizzes.length > 0 ? (
        <section className="report__section">
          <h2>Quiz results</h2>
          {report.quizzes.map((quiz, index) => (
            <table key={index} className="table report__table">
              <caption>{quiz.title} · top {quiz.top.length}</caption>
              <tbody>
                {quiz.top.map((row) => (
                  <tr key={`${row.rank}-${row.name}`}>
                    <td>{ordinal(row.rank)}</td>
                    <td>{row.name}</td>
                    <td className="num tabular">{row.score.toLocaleString('en-PH')} points</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        </section>
      ) : null}

      {report.bingo.length > 0 ? (
        <section className="report__section">
          <h2>Bingo</h2>
          <ul>
            {report.bingo.map((game, index) => (
              <li key={index}>
                {game.title}: {game.winners.length > 0 ? game.winners.join(', ') : 'no winner'}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {report.polls.length > 0 ? (
        <section className="report__section">
          <h2>Polls</h2>
          {report.polls.map((poll, index) => (
            <VoteTable key={index} result={poll} />
          ))}
        </section>
      ) : null}

      {report.questions && report.questions.asked > 0 ? (
        <section className="report__section">
          <h2>Q&amp;A</h2>
          <p>
            {report.questions.asked} {report.questions.asked === 1 ? 'question' : 'questions'} asked,{' '}
            {report.questions.answered} marked answered.
          </p>
        </section>
      ) : null}

      {report.survey && report.survey.length > 0 ? (
        <section className="report__section">
          <h2>Feedback</h2>
          {report.survey.map((question) => (
            <div key={question.id} className="report__survey">
              <h3>{question.prompt}</h3>
              <p className="muted">
                {question.responses} {question.responses === 1 ? 'answer' : 'answers'}
                {question.average !== null ? ` · average ${question.average.toFixed(1)} of 5` : ''}
              </p>
              {question.comments && question.comments.length > 0 ? (
                <ul>
                  {question.comments.map((comment, index) => (
                    <li key={index}>{comment}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}
        </section>
      ) : null}
    </main>
  );
}
