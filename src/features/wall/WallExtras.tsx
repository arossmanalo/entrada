import { useCallback, useEffect, useMemo, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { photoUrl, type WallExtra } from '../../api/extras';
import { listApprovedPhotos } from '../../api/photos';
import { DriftWall } from '../../components/DriftWall';
import { useResource } from '../../hooks/useResource';
import { useWallPing } from '../../hooks/useWallPing';
import { scatter } from '../../lib/stableOrder';
import { Countdown } from '../../components/Countdown';
import { bingoLabel, BINGO_LETTERS } from '../../lib/bingo';
import { formatDuration } from '../../lib/time';
import { resolveAnimation, SHUFFLE } from '../../lib/raffle/animationChoice';
import { RevealPlayer } from '../raffle/RevealPlayer';
import { WinnerCard } from '../raffle/WinnerCard';
import { createStageSound, type StageSound } from '../raffle/sound';


function BingoWall({ extra, hubUrl }: { extra: Extract<WallExtra, { mode: 'bingo' }>; hubUrl: string }) {
  const called = new Set(extra.called);
  const last = extra.called[extra.called.length - 1];
  return (
    <section className="wall__poll wall__bingo" aria-live="polite">
      <div className="wall__quiz-top">
        <p className="wall__arrivals-title">
          {extra.title} · {extra.status === 'live' ? `${extra.called.length} called` : 'Game over'}
        </p>
      </div>
      {last !== undefined ? (
        <p className="wall__bingo-last" aria-label={`Last number: ${bingoLabel(last)}`}>
          {bingoLabel(last)}
        </p>
      ) : (
        <p className="wall__waiting">The first number appears here when the host calls it.</p>
      )}
      <table className="wall__bingo-board" aria-label="Numbers called so far">
        <tbody>
          {BINGO_LETTERS.map((letter, row) => (
            <tr key={letter}>
              <th scope="row">{letter}</th>
              {Array.from({ length: 15 }, (_, i) => row * 15 + i + 1).map((n) => (
                <td key={n} className={called.has(n) ? 'wall__bingo-cell wall__bingo-cell--called' : 'wall__bingo-cell'}>
                  {n}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="wall__poll-foot">
        {extra.winners.length > 0
          ? `BINGO: ${extra.winners.join(', ')}`
          : `Play on your phone at ${hubUrl.replace(/^https?:\/\//, '')}`}
      </p>
    </section>
  );
}

function TeamsWall({ extra }: { extra: Extract<WallExtra, { mode: 'teams' }> }) {
  return (
    <section className="wall__full wall__teams" aria-live="polite">
      <p className="wall__arrivals-title">{extra.name}</p>
      <ol className="wall__teams-grid">
        {extra.teams.map((members, index) => (
          <li key={index} className="wall__team" style={{ animationDelay: `${index * 120}ms` }}>
            <h2 className="wall__team-name">Team {index + 1}</h2>
            <ul className="wall__team-members">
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
    <section className="wall__award" aria-live="polite">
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
  useEffect(() => {
    sound?.fanfare();
  }, [sound]);
  return <span className="wall__timer-digits">Time’s up</span>;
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
      <span className="wall__timer-digits tabular">{formatDuration(Math.ceil(left))}</span>
    );

  return (
    <section className="wall__full wall__timer" aria-live="off">
      {extra.label ? <p className="wall__timer-label">{extra.label}</p> : null}
      {extra.running ? (
        <Countdown key={`${extra.secondsLeft}`} seconds={extra.secondsLeft}>
          {digits}
        </Countdown>
      ) : (
        <>
          {digits(extra.secondsLeft)}
          {extra.secondsLeft > 0 ? <p className="wall__timer-label">Paused</p> : null}
        </>
      )}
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
      <section className="wall__full wall__photos">
        <p className="wall__waiting">
          {photos.error ? `Couldn’t load the photos. ${photos.error}` : `Photos appear here once the host approves them. ${share}`}
        </p>
      </section>
    );
  }
  return (
    <section className="wall__full wall__photos wall__photos--drift">
      <div className="wall__drift">
        <DriftWall
          items={items}
          label={`Guests’ photos, ${items.length} in all`}
          columns={6}
          tileWidth={300}
          tileHeight={210}
          gap={24}
          speed={38}
        />
      </div>
      <p className="wall__poll-foot">{share}</p>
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
