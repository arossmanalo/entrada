import type { Cue } from './cues';
import { createBand, createDesk, type Band } from './instruments';

interface Studio {
  context: AudioContext;
  desk: AudioNode;
}

/** One for the whole page: a browser gives out only a few, and unlocking one does it for all. */
let studio: Studio | null = null;
/** Whether the host wants the raffle heard. */
let wanted = true;
const listeners = new Set<() => void>();

function openStudio(): Studio | null {
  if (studio) return studio;
  try {
    const context = new AudioContext();
    context.addEventListener('statechange', () => listeners.forEach((listener) => listener()));
    studio = { context, desk: createDesk(context) };
  } catch (error: unknown) {
    // A laptop with no sound at all still has to show the draw.
    console.error('This browser can’t play the raffle’s sounds.', error);
  }
  return studio;
}

/** The admin's live preview is the main screen again in a frame, and would play it all twice. */
const isFramed = () => window.parent !== window;

/** Browsers keep a page silent until it is clicked, or opened by a click in the admin. */
export function unlockSound(): void {
  if (!wanted || isFramed()) return;
  openStudio()
    ?.context.resume()
    .catch((error: unknown) => console.error('The raffle’s sound did not start.', error));
}

/** Follows the host's switch at once, in the middle of a draw too. */
export function setSoundWanted(next: boolean): void {
  wanted = next;
  if (wanted) unlockSound();
  else studio?.context.suspend().catch((error: unknown) => console.error('The raffle’s sound did not stop.', error));
}

/** True when the host wants sound and the browser won't allow it yet. */
export function isSoundBlocked(): boolean {
  return wanted && studio?.context.state !== 'running';
}

export function onSoundChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Sounds are handed over this far ahead, and one this late is left out. */
const AHEAD = 0.18;
const LATE = 0.12;
const EVERY_MS = 45;
const FADE = 0.08;

/**
 * Plays a draw's sounds against the page's own clock, from `startedAt`. Returns what stops them,
 * for a draw that is taken off half way. Nothing here can stop the draw itself.
 */
export function playCues(cues: readonly Cue[], startedAt: number): () => void {
  // Set up with the sound off too, so it can be turned on half way.
  const open = isFramed() ? null : openStudio();
  if (!open) return () => {};
  unlockSound();
  const { context, desk } = open;
  const volume = context.createGain();
  volume.connect(desk);
  const band: Band = createBand(context, volume);
  const waiting = [...cues].sort((a, b) => a.time - b.time);

  const play = () => {
    const now = (performance.now() - startedAt) / 1000;
    while (waiting[0] && waiting[0].time < now + AHEAD) {
      const cue = waiting.shift();
      if (!cue || cue.time < now - LATE || !wanted || context.state !== 'running') continue;
      band(cue, context.currentTime + Math.max(0, cue.time - now));
    }
    if (waiting.length === 0) clearInterval(timer);
  };
  const timer = setInterval(play, EVERY_MS);
  play();

  return () => {
    clearInterval(timer);
    volume.gain.setTargetAtTime(0, context.currentTime, FADE / 3);
    setTimeout(() => volume.disconnect(), FADE * 1000 * 3);
  };
}
