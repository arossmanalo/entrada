import { useEffect, useState } from 'react';
import { isSoundBlocked, onSoundChange, unlockSound } from './stageAudio';

const ASK = 'ask';
const ASK_MS = 2_000;
/** A main screen that has missed two questions has been closed. */
const GONE_MS = 5_000;

const channelFor = (eventId: string) => new BroadcastChannel(`entrada-sound:${eventId}`);

/**
 * Run by the main screen. A browser keeps a page opened by address or reloaded silent until
 * someone clicks it: this waits for that click, and lets the admin know. It shows nothing itself.
 */
export function useSoundOnScreen(eventId: string): void {
  useEffect(() => {
    // The admin's live preview is this same page, and never plays.
    if (window.parent !== window) return;
    const channel = channelFor(eventId);
    const tell = () => channel.postMessage(isSoundBlocked());
    channel.addEventListener('message', (message) => {
      if (message.data === ASK) tell();
    });
    const stop = onSoundChange(tell);
    window.addEventListener('pointerdown', unlockSound);
    window.addEventListener('keydown', unlockSound);
    unlockSound();
    return () => {
      channel.close();
      stop();
      window.removeEventListener('pointerdown', unlockSound);
      window.removeEventListener('keydown', unlockSound);
    };
  }, [eventId]);
}

/** Run by the admin: true while the browser is keeping this computer's main screen silent. */
export function useScreenBlocked(eventId: string): boolean {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const channel = channelFor(eventId);
    let heardAt = 0;
    channel.addEventListener('message', (message) => {
      if (typeof message.data !== 'boolean') return;
      heardAt = Date.now();
      setBlocked(message.data);
    });
    const ask = () => {
      if (Date.now() - heardAt > GONE_MS) setBlocked(false);
      channel.postMessage(ASK);
    };
    const timer = setInterval(ask, ASK_MS);
    ask();
    return () => {
      clearInterval(timer);
      channel.close();
    };
  }, [eventId]);
  return blocked;
}
