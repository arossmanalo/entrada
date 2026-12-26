import { useCallback, useEffect, useRef, useState } from 'react';
import { Monitor } from 'lucide-react';
import { Skeleton } from '../../components/Skeleton';
import { errorMessage } from '../../api/errors';
import { loadScreenData, setMainScreen } from '../../api/screen';
import { SlideMark } from '../../components/SlideMark';
import { useActiveInView } from '../../hooks/useActiveInView';
import { useResource } from '../../hooks/useResource';
import { useWallPing } from '../../hooks/useWallPing';
import {
  activityOnScreen,
  buildScreenGroups,
  isOnScreen,
  SCREEN_ACTIVITIES,
  type ScreenActivity,
  type ScreenItem,
} from '../../lib/screenChoices';
import { BingoTab } from '../bingo/BingoTab';
import { useEventContext } from '../events/eventContext';
import { PhotosTab } from '../photos/PhotosTab';
import { PollsTab } from '../polls/PollsTab';
import { PrizesTab } from '../prizes/PrizesTab';
import { QuestionsTab } from '../questions/QuestionsTab';
import { QuizzesTab } from '../quiz/QuizzesTab';
import { ToolsTab } from '../tools/ToolsTab';
import { TriviasTab } from '../trivia/TriviasTab';
import { MainScreenLink } from './MainScreenLink';
import { ScreenPreview } from './ScreenPreview';
import { ScreenTally } from './ScreenTally';
import './ScreenControlTab.css';

const PINGS = ['wall_mode', 'poll', 'quiz', 'trivia', 'bingo', 'teams', 'photos', 'qna', 'raffle'];

/** Each activity's own controls, the same ones its tab shows. */
function ActivityControls({ activity }: { activity: Exclude<ScreenActivity, 'overview'> }) {
  switch (activity) {
    case 'quiz':
      return <QuizzesTab />;
    case 'trivia':
      return <TriviasTab />;
    case 'polls':
      return <PollsTab kind="poll" />;
    case 'awards':
      return <PollsTab kind="award" />;
    case 'questions':
      return <QuestionsTab />;
    case 'bingo':
      return <BingoTab />;
    case 'raffle':
      return <PrizesTab />;
    case 'tools':
      return <ToolsTab />;
    case 'photos':
      return <PhotosTab />;
  }
}

/** The row that opens each activity's controls, marking the one the room is watching. */
function ActivityPicker({
  activity,
  onScreen,
  onPick,
}: {
  activity: ScreenActivity;
  onScreen: ScreenActivity;
  onPick: (activity: ScreenActivity) => void;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  useActiveInView(rowRef, '[aria-pressed="true"]', activity);

  return (
    <div ref={rowRef} className="screen-control__activities" role="group" aria-label="Controls">
      <SlideMark className="screen-control__mark" selector="[aria-pressed='true']" activeKey={activity} />
      {SCREEN_ACTIVITIES.map((option) => (
        <button
          key={option.id}
          type="button"
          className="screen-control__activity"
          aria-pressed={option.id === activity}
          onClick={() => onPick(option.id)}
        >
          {option.id === onScreen && option.id !== 'overview' ? (
            <span className="screen-control__live">
              <span className="visually-hidden">On screen: </span>
            </span>
          ) : null}
          {option.label}
        </button>
      ))}
    </div>
  );
}

/**
 * The host's controller for the evening: what's on the main screen now, each activity's
 * controls (add a quiz, step through its questions, call bingo, draw the raffle…) and a
 * one-tap switch for everything. Guests' phones follow whatever is put on screen.
 */
export function ScreenControlTab() {
  const { event } = useEventContext();
  const load = useCallback(() => loadScreenData(event.id), [event.id]);
  const data = useResource(load);
  const { reload } = data;
  const [switching, setSwitching] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Follows what's on screen until the host opens other controls.
  const [picked, setPicked] = useState<ScreenActivity | null>(null);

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
      <Skeleton label="Loading the main screen controls…" />
    );
  }

  const groups = buildScreenGroups(data.data);
  const now = data.data.now;
  const firstPrizeId = data.data.prizes[0]?.id ?? null;
  const current = groups.flatMap((group) => group.items).find((item) => isOnScreen(item.target, now, firstPrizeId));
  const onScreenActivity = activityOnScreen(now, data.data.polls);
  const activity = picked ?? onScreenActivity;

  return (
    <div className="screen-control">
      <div className="screen-control__main">
        <div className="screen-control__desk">
          <ScreenPreview eventId={event.id} />
          <div className="screen-control__now">
            <p className="screen-control__on">On screen now</p>
            <p key={current?.key ?? 'welcome'} className="screen-control__current scene-enter">
              {current ? current.label : 'Arrivals'}
            </p>
            <MainScreenLink className="btn" eventId={event.id}>
              <Monitor size={18} aria-hidden="true" />
              Open main screen
            </MainScreenLink>
          </div>
        </div>
        <ActivityPicker activity={activity} onScreen={onScreenActivity} onPick={setPicked} />

        {activity !== 'overview' ? (
          <ActivityControls activity={activity} />
        ) : (
          <>
            <p className="muted">
              Pick what the main screen shows. Guests’ phones switch with it: a poll to vote on, the quiz answers, their
              bingo card. Open an activity above to add to it or run it.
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
          </>
        )}
      </div>
      <ScreenTally eventId={event.id} slug={event.slug} data={data.data} />
    </div>
  );
}
