import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { photoUrl, type WallExtra } from '../../api/extras';
import { listApprovedPhotos } from '../../api/photos';
import { DriftWall } from '../../components/DriftWall';
import { useResource } from '../../hooks/useResource';
import { useWallPing } from '../../hooks/useWallPing';
import { scatter } from '../../lib/stableOrder';
import { Countdown } from '../../components/Countdown';
import { bingoLabel, BINGO_LETTERS } from '../../lib/bingo';
import { teamNameSize } from '../../lib/teamNameSize';
import { formatDuration } from '../../lib/time';
import { resolveAnimation, SHUFFLE } from '../../lib/raffle/animationChoice';
import { RevealPlayer } from '../raffle/RevealPlayer';
import { WinnerCard } from '../raffle/WinnerCard';
import { createStageSound, type StageSound } from '../raffle/sound';
import { FitText } from '../stage/FitText';
import { Ornament } from '../stage/Ornament';
import { RippleContext } from '../stage/ripple';
import './WallExtras.css';

function BingoWall({ extra, hubUrl }: { extra: Extract<WallExtra, { mode: 'bingo' }>; hubUrl: string }) {
  const called = new Set(extra.called);
  const last = extra.called[extra.called.length - 1];
  return (
    <section className="scene" aria-live="polite">
      <div className="wall__bingo">
        {last !== undefined ? (
          <p className="wall__bingo-last">
            <span className="visually-hidden">Last number: {bingoLabel(last)}</span>
            <span className="wall__bingo-ball" key={last} aria-hidden="true">
              <span>{BINGO_LETTERS[Math.floor((last - 1) / 15)]}</span>
              <span className="wall__bingo-number">{last}</span>
            </span>
          </p>
        ) : (
          <p className="scene__note">The first number appears here when the host calls it.</p>
        )}
        <table className="wall__bingo-board" aria-label="Numbers called so far">
          <tbody>
            {BINGO_LETTERS.map((letter, row) => (
              <tr key={letter}>
                <th scope="row">{letter}</th>
                {Array.from({ length: 15 }, (_, i) => row * 15 + i + 1).map((n) => (
                  <td key={n} className={called.has(n) ? 'wall__bingo-cell wall__bingo-cell--called' : 'wall__bingo-cell'}>
                    <span>{n}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="scene__foot">
        <span className={extra.winners.length > 0 ? 'wall__bingo-winners' : undefined}>
          {extra.winners.length > 0
            ? `Bingo! ${extra.winners.join(', ')}`
            : `Play on your phone at ${hubUrl.replace(/^https?:\/\//, '')}`}
        </span>
        <span>
          {extra.title}, {extra.status === 'live' ? `${extra.called.length} called` : 'game over'}
        </span>
      </p>
    </section>
  );
}

/** The most team columns that still leave a name enough room. */
const TEAM_COLUMNS = 5;

function TeamsWall({ extra }: { extra: Extract<WallExtra, { mode: 'teams' }> }) {
  const columns = Math.min(TEAM_COLUMNS, Math.max(1, extra.teams.length));
  return (
    <section className="scene" aria-live="polite">
      <h2 className="scene__question scene__question--short">
        <FitText className="write-in" text={extra.name} aspect={9} maxLines={1} />
      </h2>
      <Ornament />
      <ol
        className="wall__teams"
        style={{
          gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
          fontSize: `calc(${teamNameSize(extra.teams, columns).toFixed(2)} * var(--u))`,
        }}
      >
        {extra.teams.map((members, index) => (
          <li key={index} className="wall__team" style={{ animationDelay: `${index * 120}ms` }}>
            <h3>Team {index + 1}</h3>
            <ul>
              {members.map((name, i) => (
                <li key={`${i}-${name}`}>{name}</li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Plays once per pick (the parent keys it by the pick time), then shows the name. */
function PickReveal({ extra }: { extra: Extract<WallExtra, { mode: 'pick' }> }) {
  const [animation] = useState(() => resolveAnimation(SHUFFLE, null, Math.random));
  const [done, setDone] = useState(false);
  return (
    <section className="scene scene--centre" aria-live="polite">
      {done ? (
        <WinnerCard name={extra.fullName} groupLabel={null} prizeName={extra.label ?? 'You’re up'} status="won" celebrate />
      ) : (
        <RevealPlayer
          animation={animation}
          winner={extra.fullName}
          names={extra.sampleNames}
          onDone={() => setDone(true)}
        />
      )}
    </section>
  );
}

function TimesUp({ sound }: { sound: StageSound | null }) {
  const ripple = useContext(RippleContext);
  useEffect(() => {
    sound?.fanfare();
  }, [sound]);
  useEffect(() => ripple(), [ripple]);
  return <FitText className="write-in" text="Time’s up" aspect={3} foil />;
}

function TimerWall({ extra }: { extra: Extract<WallExtra, { mode: 'timer' }> }) {
  const [sound, setSound] = useState<StageSound | null>(null);

  useEffect(
    () => () => {
      sound?.close();
    },
    [sound],
  );

  const digits = (left: number) =>
    left <= 0 ? (
      <TimesUp sound={sound} />
    ) : (
      <FitText text={formatDuration(Math.ceil(left))} aspect={3} maxLines={1} foil />
    );

  return (
    <section className="scene scene--centre" aria-live="off">
      {extra.label ? <p className="wall__timer-label">{extra.label}</p> : null}
      <div className="wall__timer">
        {extra.running ? (
          <Countdown key={`${extra.secondsLeft}`} seconds={extra.secondsLeft}>
            {digits}
          </Countdown>
        ) : (
          digits(extra.secondsLeft)
        )}
      </div>
      <Ornament />
      {!extra.running && extra.secondsLeft > 0 ? <p className="wall__timer-label">Paused</p> : null}
      {!sound ? (
        <button className="wall__sound" type="button" onClick={() => setSound(createStageSound())}>
          <Volume2 size={18} aria-hidden="true" /> Sound at the end
        </button>
      ) : null}
    </section>
  );
}

const PHOTO_PINGS = ['photos'];

/** Every approved photo drifting across a tilted wall, in a random order that stays put. */
function PhotoWall({ eventId, slug, hubUrl }: { eventId: string; slug: string; hubUrl: string }) {
  const load = useCallback(() => listApprovedPhotos(eventId), [eventId]);
  const photos = useResource(load);
  const { reload } = photos;
  useWallPing(slug, PHOTO_PINGS, () => void reload());

  const items = useMemo(
    () =>
      scatter(photos.data ?? [], (photo) => photo.id).map((photo) => ({
        id: photo.id,
        image: photoUrl(photo.path),
      })),
    [photos.data],
  );

  const share = `Share yours from your phone at ${hubUrl.replace(/^https?:\/\//, '')}`;
  if (items.length === 0) {
    return (
      <section className="scene scene--centre">
        <p className="scene__note">
          {photos.error ? `Couldn’t load the photos. ${photos.error}` : `Photos appear here once the host approves them. ${share}`}
        </p>
      </section>
    );
  }
  return (
    <section className="scene scene--photos">
      <div className="wall__drift">
        <DriftWall
          items={items}
          label={`Guests’ photos, ${items.length} in all`}
          columns={6}
          tileWidth={300}
          tileHeight={210}
          gap={24}
          radius={0}
          speed={38}
        />
      </div>
      <p className="scene__foot">
        <span>{share}</span>
      </p>
    </section>
  );
}

/** Full-screen modes hide the arrivals count and QR. */
export function isFullScreenExtra(extra: WallExtra): boolean {
  return extra.mode !== 'bingo';
}

export function WallExtraView({
  extra,
  eventId,
  slug,
  hubUrl,
}: {
  extra: WallExtra;
  eventId: string;
  slug: string;
  hubUrl: string;
}) {
  switch (extra.mode) {
    case 'bingo':
      return <BingoWall extra={extra} hubUrl={hubUrl} />;
    case 'teams':
      return <TeamsWall extra={extra} />;
    case 'pick':
      return <PickReveal key={extra.pickedAt} extra={extra} />;
    case 'timer':
      return <TimerWall extra={extra} />;
    case 'photos':
      return <PhotoWall eventId={eventId} slug={slug} hubUrl={hubUrl} />;
  }
}
