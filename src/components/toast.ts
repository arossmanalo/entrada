import { useSyncExternalStore } from 'react';

export type Toast = { id: number; message: string; leaving: boolean };

/** How long a message stays, then how long it takes to slide away. */
const SHOW_MS = 3000;
const LEAVE_MS = 200;
const MAX_SHOWN = 3;

let toasts: readonly Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function publish(next: readonly Toast[]) {
  toasts = next;
  listeners.forEach((listener) => listener());
}

/** A short confirmation that slides in at the corner, such as "Theme saved", then goes. */
export function showToast(message: string) {
  const id = nextId++;
  publish([...toasts, { id, message, leaving: false }].slice(-MAX_SHOWN));
  setTimeout(() => {
    publish(toasts.map((toast) => (toast.id === id ? { ...toast, leaving: true } : toast)));
    setTimeout(() => publish(toasts.filter((toast) => toast.id !== id)), LEAVE_MS);
  }, SHOW_MS);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useToasts(): readonly Toast[] {
  return useSyncExternalStore(subscribe, () => toasts);
}
