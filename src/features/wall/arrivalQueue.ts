import type { Arrival } from '../../api/public';

export interface Greeting {
  key: string;
  firstName: string;
}

export interface ArrivalQueue {
  /** Everyone already greeted, waiting, or here before the screen opened. */
  seen: ReadonlySet<string>;
  /** Check-ins older than this were here before the screen opened, listed then or not. */
  since: number;
  /** Who is on stage, then those still to be greeted, in the order they arrived. */
  waiting: readonly Greeting[];
}

function keyOf(arrival: Arrival): string {
  return `${arrival.checkedInAt}-${arrival.firstName}`;
}

/** Nobody who is already here is greeted, so a reload doesn't replay old welcomes. */
export function startQueue(arrivals: readonly Arrival[]): ArrivalQueue {
  const times = arrivals.map((arrival) => Date.parse(arrival.checkedInAt));
  return {
    seen: new Set(arrivals.map(keyOf)),
    since: times.length > 0 ? Math.min(...times) : -Infinity,
    waiting: [],
  };
}

/**
 * Lines up whoever is new. `arrivals` is the latest list, newest first. Gives the same queue
 * back when nobody is.
 */
export function joinQueue(queue: ArrivalQueue, arrivals: readonly Arrival[]): ArrivalQueue {
  const fresh = arrivals.filter(
    // Undoing a check-in brings an older one back into the list; that guest isn't new.
    (arrival) => !queue.seen.has(keyOf(arrival)) && Date.parse(arrival.checkedInAt) >= queue.since,
  );
  if (fresh.length === 0) return queue;
  const greetings = fresh.map((arrival) => ({ key: keyOf(arrival), firstName: arrival.firstName })).reverse();
  return {
    ...queue,
    seen: new Set([...queue.seen, ...greetings.map((greeting) => greeting.key)]),
    waiting: [...queue.waiting, ...greetings],
  };
}

/** The guest on stage has had their welcome. */
export function nextInQueue(queue: ArrivalQueue): ArrivalQueue {
  return { ...queue, waiting: queue.waiting.slice(1) };
}
