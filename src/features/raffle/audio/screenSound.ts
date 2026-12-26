import { useEffect, useState } from 'react';
import { isSoundWanted, onSoundWanted } from './soundSetting';
import { isSoundOn, onSoundChange, silence, unlockSound } from './stageAudio';

/** What the admin knows of the main screen in this browser: not open, able to play, or blocked. */
export type ScreenSound = 'closed' | 'ready' | 'blocked';

const ASK = 'ask';
const ASK_MS = 2_000;
/** A main screen that has missed two questions has been closed. */
const GONE_MS = 5_000;

const channelFor = (eventId: string) => new BroadcastChannel(`entrada-sound:${eventId}`);

/**
 * Run by the main screen: follows the host's setting, and tells the admin whether the browser
 * lets it play. It shows nothing itself. A page opened by address or reloaded stays silent until
 * someone clicks it, or opens it again from the admin.
 */
export function useSoundOnScreen(eventId: string): void {
  useEffect(() => {
    // The admin's live preview is this same page, and would play everything twice.
    if (window.parent !== window) return;
    const channel = channelFor(eventId);
    const tell = () => channel.postMessage(isSoundOn() ? 'ready' : 'blocked');
    const follow = () => (isSoundWanted() ? unlockSound() : silence());
    channel.addEventListener('message', (message) => {
      if (message.data === ASK) tell();
    });
    const stops = [onSoundChange(tell), onSoundWanted(follow)];
    window.addEventListener('pointerdown', follow);
    window.addEventListener('keydown', follow);
    follow();
    return () => {
      channel.close();
      for (const stop of stops) stop();
      window.removeEventListener('pointerdown', follow);
      window.removeEventListener('keydown', follow);
    };
  }, [eventId]);
}

/** Run by the admin: how the main screen in this browser is doing. */
export function useScreenSound(eventId: string): ScreenSound {
  const [screen, setScreen] = useState<ScreenSound>('closed');
  useEffect(() => {
    const channel = channelFor(eventId);
    let heardAt = 0;
    channel.addEventListener('message', (message) => {
      if (message.data !== 'ready' && message.data !== 'blocked') return;
      heardAt = Date.now();
      setScreen(message.data);
    });
    const ask = () => {
      if (Date.now() - heardAt > GONE_MS) setScreen('closed');
      channel.postMessage(ASK);
    };
    const timer = setInterval(ask, ASK_MS);
    ask();
    return () => {
      clearInterval(timer);
      channel.close();
    };
  }, [eventId]);
  return screen;
}
