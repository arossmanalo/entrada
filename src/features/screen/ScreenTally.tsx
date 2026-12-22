import { useCallback } from 'react';
import { listGuests } from '../../api/guests';
import { useResource } from '../../hooks/useResource';
import { useWallPing } from '../../hooks/useWallPing';
import type { ScreenData } from '../../lib/screenChoices';

const CHECK_IN_PINGS = ['check_in'];

function plural(count: number, one: string, many: string) {
  return count === 1 ? one : many;
}

/** The evening's tally beside the controls: who's in, and what's ready to run. */
export function ScreenTally({ eventId, slug, data }: { eventId: string; slug: string; data: ScreenData }) {
  const load = useCallback(() => listGuests(eventId), [eventId]);
  const guests = useResource(load);
  const { reload } = guests;
  useWallPing(slug, CHECK_IN_PINGS, () => void reload());

  const total = guests.data?.length ?? 0;
  const checkedIn = guests.data?.filter((guest) => guest.checkedInAt !== null).length ?? 0;
  const polls = data.polls.filter((poll) => poll.kind === 'poll').length;
  const awards = data.polls.length - polls;
  const ready = [
    { label: plural(data.quizzes.length, 'quiz', 'quizzes'), count: data.quizzes.length },
    { label: plural(data.trivias.length, 'trivia', 'trivias'), count: data.trivias.length },
    { label: plural(polls, 'poll', 'polls'), count: polls },
    { label: plural(awards, 'award', 'awards'), count: awards },
    { label: plural(data.prizes.length, 'raffle prize', 'raffle prizes'), count: data.prizes.length },
    { label: plural(data.splits.length, 'team split', 'team splits'), count: data.splits.length },
  ];

  return (
    <aside className="screen-tally" aria-label="Tonight’s tally">
      <section className="screen-tally__panel">
        <h2>Checked in</h2>
        {guests.data ? (
          <p className="screen-tally__count">
            <span className="serial">{checkedIn}</span>
            <span className="screen-tally__of">
              of <span className="serial">{total}</span> {plural(total, 'guest', 'guests')}
            </span>
          </p>
        ) : guests.error ? (
          <p className="muted">Couldn’t count guests. {guests.error}</p>
        ) : (
          <p className="muted">Counting…</p>
        )}
      </section>
      <section className="screen-tally__panel">
        <h2>Ready to run</h2>
        <ul className="screen-tally__list">
          {ready.map((item) => (
            <li key={item.label}>
              <span className="serial">{item.count}</span> {item.label}
            </li>
          ))}
          <li>Bingo: {data.bingo ? data.bingo.title : 'no game yet'}</li>
        </ul>
      </section>
    </aside>
  );
}
