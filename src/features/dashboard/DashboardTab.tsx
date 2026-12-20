import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Skeleton } from '../../components/Skeleton';
import { listDraws } from '../../api/draws';
import { listGuests } from '../../api/guests';
import { RollingNumber } from '../../components/RollingNumber';
import { useCheckInFeed } from '../../hooks/useCheckInFeed';
import { useResource } from '../../hooks/useResource';
import { bucketArrivals, bucketMinutesFor, countByGroup, percent } from '../../lib/stats';
import { useEventContext } from '../events/eventContext';
import { ArrivalsChart } from './ArrivalsChart';
import './DashboardTab.css';

/** Batch bursts of live check-ins into one refetch. */
const REFRESH_DELAY_MS = 1500;

export function DashboardTab() {
  const { event } = useEventContext();
  const load = useCallback(async () => {
    const [guests, draws] = await Promise.all([listGuests(event.id), listDraws(event.id)]);
    return { guests, draws };
  }, [event.id]);
  const data = useResource(load);
  const { reload } = data;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useCheckInFeed(event.id, () => {
    if (timer.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      void reload();
    }, REFRESH_DELAY_MS);
  });
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const stats = useMemo(() => {
    if (!data.data) return null;
    const { guests, draws } = data.data;
    const times = guests.flatMap((guest) => (guest.checkedInAt ? [guest.checkedInAt] : []));
    const minutes = bucketMinutesFor(times);
    return {
      total: guests.length,
      checkedIn: times.length,
      walkIns: guests.filter((guest) => guest.source !== 'imported').length,
      onList: guests.filter((guest) => guest.source === 'imported').length,
      winners: draws.filter((draw) => draw.status !== 'forfeited').length,
      minutes,
      buckets: bucketArrivals(times, minutes),
      groups: countByGroup(guests),
    };
  }, [data.data]);

  if (!stats) {
    return data.error ? (
      <div className="notice notice--error" role="alert">
        <p>Couldn’t load the dashboard. {data.error}</p>
        <button className="btn btn--small" type="button" onClick={() => void reload()}>
          Try again
        </button>
      </div>
    ) : (
      <Skeleton label="Loading dashboard…" shape="figures" />
    );
  }

  return (
    <div className="dashboard">
      <dl className="dashboard__figures stagger">
        <div className="figure figure--lead">
          <dt>Checked in</dt>
          <dd>
            <RollingNumber className="figure__value" value={stats.checkedIn} />
            <span className="figure__of">
              of {stats.total} · {percent(stats.checkedIn, stats.total)}%
            </span>
          </dd>
        </div>
        <div className="figure">
          <dt>Still expected</dt>
          <dd>
            <RollingNumber className="figure__value" value={stats.total - stats.checkedIn} />
          </dd>
        </div>
        <div className="figure">
          <dt>Not on the list</dt>
          <dd>
            <RollingNumber className="figure__value" value={stats.walkIns} />
            <span className="figure__of">{stats.onList === 0 ? 'no list imported' : 'added at the door'}</span>
          </dd>
        </div>
        <div className="figure">
          <dt>Prizes won</dt>
          <dd>
            <RollingNumber className="figure__value" value={stats.winners} />
          </dd>
        </div>
      </dl>

      <section className="section">
        <h2>Arrivals</h2>
        {stats.buckets.length === 0 ? (
          <p className="muted">Nobody has checked in yet. The chart fills in as guests arrive.</p>
        ) : (
          <ArrivalsChart buckets={stats.buckets} minutes={stats.minutes} timeZone={event.timezone} />
        )}
      </section>

      <section className="section">
        <h2>By group</h2>
        {stats.total === 0 ? (
          <p className="muted">Add guests with a group (department, section, ticket type) to see the split here.</p>
        ) : (
          <table className="table dashboard__groups">
            <thead>
              <tr>
                <th>Group</th>
                <th className="num">Checked in</th>
                <th className="num">On list</th>
                <th className="dashboard__bar-col">
                  <span className="visually-hidden">Share checked in</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {stats.groups.map((group) => (
                <tr key={group.group}>
                  <td>{group.group}</td>
                  <td className="num">{group.checkedIn}</td>
                  <td className="num">{group.total}</td>
                  <td className="dashboard__bar-col">
                    <span className="share-bar" title={`${percent(group.checkedIn, group.total)}% checked in`}>
                      <span style={{ width: `${percent(group.checkedIn, group.total)}%` }} />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
