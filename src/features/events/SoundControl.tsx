import { useSyncExternalStore } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { useScreenSound } from '../raffle/audio/screenSound';
import { isSoundWanted, onSoundWanted, setSoundWanted } from '../raffle/audio/soundSetting';
import { openMainScreen } from '../screen/openMainScreen';

/** Turns the raffle's sounds on the main screen on and off, from beside the button that opens it. */
export function SoundControl({ eventId }: { eventId: string }) {
  const wanted = useSyncExternalStore(onSoundWanted, isSoundWanted);
  const screen = useScreenSound(eventId);

  if (wanted && screen === 'blocked') {
    return (
      <button
        className="btn btn--small event-layout__sound event-layout__sound--blocked"
        type="button"
        title="The browser is keeping the main screen silent. This opens it again with sound."
        onClick={() => openMainScreen(eventId, { again: true })}
      >
        <VolumeX size={16} aria-hidden="true" />
        Allow raffle sound
      </button>
    );
  }
  const Icon = wanted ? Volume2 : VolumeX;
  return (
    <button
      className={`btn btn--small event-layout__sound${screen === 'closed' ? ' event-layout__sound--idle' : ''}`}
      type="button"
      role="switch"
      aria-checked={wanted}
      title="Plays from the main screen on this computer"
      onClick={() => setSoundWanted(!wanted)}
    >
      <Icon size={16} aria-hidden="true" />
      Raffle sound: {wanted ? 'on' : 'off'}
    </button>
  );
}
