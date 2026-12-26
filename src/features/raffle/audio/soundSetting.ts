/** Whether the host wants the raffle heard. Kept in the browser that shows the main screen. */
const KEY = 'entrada:raffle-sound';
const listeners = new Set<() => void>();

export function isSoundWanted(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    // A browser that keeps nothing has never been told to turn it off.
    return true;
  }
}

export function setSoundWanted(wanted: boolean): void {
  localStorage.setItem(KEY, wanted ? 'on' : 'off');
  // The browser only tells the other tabs.
  for (const listener of listeners) listener();
}

export function onSoundWanted(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}
