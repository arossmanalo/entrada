import { useEffect, useSyncExternalStore } from 'react';
import { VolumeX } from 'lucide-react';
import { isSoundOn, onSoundChange, unlockSound } from './stageAudio';
import './SoundSwitch.css';

/**
 * Asks for the one click a browser needs before it lets the main screen make a sound. Any click
 * or key on the page will do, and then this is gone.
 */
export function SoundSwitch() {
  const on = useSyncExternalStore(onSoundChange, isSoundOn);

  useEffect(() => {
    if (on) return;
    // Some browsers allow sound straight away, on a page the host already uses a lot.
    unlockSound();
    window.addEventListener('pointerdown', unlockSound);
    window.addEventListener('keydown', unlockSound);
    return () => {
      window.removeEventListener('pointerdown', unlockSound);
      window.removeEventListener('keydown', unlockSound);
    };
  }, [on]);

  if (on) return null;
  return (
    <button className="sound-switch" type="button" onClick={unlockSound}>
      <VolumeX size={18} aria-hidden="true" /> Turn on raffle sound
    </button>
  );
}
