import { useCallback, useEffect, useRef } from 'react';

/** Every reveal animation takes the already-drawn winner and decorative names, and reports when it is done. */
export interface RevealProps {
  winner: string;
  /** Other checked-in names, winner excluded; may be empty for a pool of one. */
  names: readonly string[];
  onDone: () => void;
}

/** Keep the latest callback without restarting an animation when the parent re-renders. */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

export function shuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = copy[i];
    const b = copy[j];
    if (a !== undefined && b !== undefined) {
      copy[i] = b;
      copy[j] = a;
    }
  }
  return copy;
}

/** At least `min` decoys: repeat what we have, or the winner when the pool is a single person. */
export function padNames(names: readonly string[], winner: string, min: number): string[] {
  const source = names.length > 0 ? names : [winner];
  const result: string[] = [];
  while (result.length < min) result.push(...source);
  return result.slice(0, Math.max(min, names.length));
}

export function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

export function pick<T>(items: readonly T[], fallback: T): T {
  return items[Math.floor(Math.random() * items.length)] ?? fallback;
}

/** Read a theme colour (an `--ev-*` variable) for canvas drawing. */
export function themeColor(element: Element, name: string, fallback: string): string {
  return getComputedStyle(element).getPropertyValue(name).trim() || fallback;
}

/** setTimeout that is cleared when the animation unmounts (or is skipped). */
export function useTimers() {
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      for (const timer of timers.current) clearTimeout(timer);
      timers.current = [];
    },
    [],
  );
  return useCallback((callback: () => void, ms: number) => {
    timers.current.push(setTimeout(callback, ms));
  }, []);
}

export const EASE_OUT_STRONG = 'cubic-bezier(0.12, 0.7, 0.15, 1)';
