import { useEffect, useState } from 'react';
import facts from './pieces/facts.json';

/**
 * The solid parts of the Gold script design: white letters and numbers, gold words, pearls and
 * balloons. They are pictures, rendered ahead of time with real light, so the slowest laptop shows
 * them as well as the fastest. docs/event-designs/source/gold-script makes them.
 */

/** A picture's size and place, in ems of the type it belongs to. */
interface PieceFacts {
  width: number;
  height: number;
  /** From where the letter starts, and from the line it stands on, to the picture's corner. */
  left?: number;
  top?: number;
}

const FACTS: Record<string, PieceFacts | undefined> = facts;
const URLS = import.meta.glob<string>('./pieces/*.webp', { eager: true, query: '?url', import: 'default' });

export interface Piece extends Required<PieceFacts> {
  name: string;
  url: string;
}

export function findPiece(name: string): Piece | null {
  const found = FACTS[name];
  const url = URLS[`./pieces/${name}.webp`];
  return found && url ? { left: 0, top: 0, ...found, name, url } : null;
}

const loading = new Map<string, Promise<HTMLImageElement>>();
/** Holding on to these keeps them decoded, so a countdown can change its digits in one frame. */
const loaded = new Map<string, HTMLImageElement>();

export function loadPiece(piece: Piece): Promise<HTMLImageElement> {
  const known = loading.get(piece.name);
  if (known) return known;
  const image = new Image();
  image.src = piece.url;
  const ready = image.decode().then(
    () => {
      loaded.set(piece.name, image);
      return image;
    },
    (error: unknown) => {
      // The next scene that needs it asks again; a venue's connection comes and goes.
      loading.delete(piece.name);
      throw error;
    },
  );
  loading.set(piece.name, ready);
  return ready;
}

/** Fetching this many at once leaves room for the event's own data on a venue's connection. */
const AT_ONCE = 4;

/**
 * Fetches every picture ahead of time, so the evening doesn't depend on the connection, and gets
 * the countdown's digits ready to show. Resolves when done; a picture that fails is asked for
 * again by the scene that needs it.
 */
export async function loadAhead(): Promise<void> {
  const names = Object.keys(FACTS).sort((a, b) => Number(b.startsWith('digit-right')) - Number(a.startsWith('digit-right')));
  const waiting = names.flatMap((name) => findPiece(name) ?? []);
  const fetchNext = async (): Promise<void> => {
    for (let piece = waiting.shift(); piece; piece = waiting.shift()) {
      if (piece.name.startsWith('digit-right')) await loadPiece(piece);
      else await fetch(piece.url);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, fetchNext));
}

/** Whether every one of these can be shown now. Until then flat lettering stands in for them. */
export function usePieces(pieces: readonly Piece[] | null): boolean {
  const key = pieces?.map((piece) => piece.name).join(' ') ?? '';
  const [ready, setReady] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    const wanted = key.split(' ').flatMap((name) => findPiece(name) ?? []);
    Promise.all(wanted.map(loadPiece)).then(
      () => {
        if (!gone) setReady(key);
      },
      (error: unknown) => console.error('Some solid lettering did not load, so it stays flat.', error),
    );
    return () => {
      gone = true;
    };
  }, [key]);
  if (pieces === null || pieces.length === 0) return false;
  return ready === key || pieces.every((piece) => loaded.has(piece.name));
}
