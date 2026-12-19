import { useCallback, useEffect, useState } from 'react';
import { Monitor } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import { loadScreenData, setMainScreen } from '../../api/screen';
import { useResource } from '../../hooks/useResource';
import { useWallPing } from '../../hooks/useWallPing';
import { buildScreenGroups, isOnScreen, type ScreenItem } from '../../lib/screenChoices';
import { useEventContext } from '../events/eventContext';
import './ScreenControlTab.css';

const PINGS = ['wall_mode', 'poll', 'quiz', 'bingo', 'teams', 'photos', 'qna', 'raffle'];

/** One place to switch the main screen; guests' phones follow whatever is put on it. */
export function ScreenControlTab() {
  const { event } = useEventContext();
  const load = useCallback(() => loadScreenData(event.id), [event.id]);
  const data = useResource(load);
  const { reload } = data;
  const [switching, setSwitching] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useWallPing(event.slug, PINGS, () => void reload());
  // A phone that slept missed the pings; catch up when it's looked at again.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload]);

  async function show(item: ScreenItem) {
    if (switching) return;
    setSwitching(item.key);
    setError(null);
    try {
      await setMainScreen(event.id, item.target);
      await reload();
    } catch (showError: unknown) {
      setError(errorMessage(showError));
    } finally {
      setSwitching(null);
    }
  }

  if (!data.data) {
    return data.error ? (
      <div className="notice notice--error" role="alert">
        <p>Couldn’t load what the main screen can show. {data.error}</p>
        <button className="btn btn--small" type="button" onClick={() => void reload()}>
          Try again
        </button>
      </div>
    ) : (
      <p className="muted">Loading…</p>
    );
  }

  const groups = buildScreenGroups(data.data);
  const now = data.data.now;
  const firstPrizeId = data.data.prizes[0]?.id ?? null;
  const current = groups.flatMap((group) => group.items).find((item) => isOnScreen(item.target, now, firstPrizeId));

  return (
    <div className="screen-control">
      <div className="screen-control__now">
        <div>
          <p className="screen-control__eyebrow">On the main screen now</p>
          <p className="screen-control__current">{current ? current.label : 'Arrivals'}</p>
        </div>
        <a className="btn" href={`/admin/e/${event.id}/screen`} target="_blank" rel="noreferrer">
          <Monitor size={18} aria-hidden="true" />
          Open main screen
        </a>
      </div>
      <p className="muted">
        Pick what the main screen shows. Guests’ phones switch with it: a poll to vote on, the quiz answers, their
        bingo card. Set things up in their own tabs first; drafts appear here once they’re open.
      </p>
      {error ? (
        <p className="notice notice--error" role="alert">
          {error}
        </p>
      ) : null}

      {groups.map((group) => (
        <section key={group.title} className="screen-control__group" aria-labelledby={`screen-${group.title}`}>
          <h2 id={`screen-${group.title}`}>{group.title}</h2>
          <ul className="screen-control__list">
            {group.items.map((item) => {
              const on = isOnScreen(item.target, now, firstPrizeId);
              return (
                <li key={item.key} className={`screen-control__item${on ? ' screen-control__item--on' : ''}`}>
                  <div className="screen-control__text">
                    <p className="screen-control__label">{item.label}</p>
                    {item.detail ? <p className="screen-control__detail">{item.detail}</p> : null}
                  </div>
                  {on ? (
                    <span className="tag tag--ok">On screen</span>
                  ) : (
                    <button
                      className="btn btn--small"
                      type="button"
                      disabled={switching !== null}
                      aria-label={`Show ${item.label} on the main screen`}
                      onClick={() => void show(item)}
                    >
                      {switching === item.key ? 'Switching…' : 'Show'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
