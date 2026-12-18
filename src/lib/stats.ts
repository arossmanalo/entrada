export interface Bucket {
  /** Start of the bucket, ms since epoch. */
  start: number;
  count: number;
}

/**
 * Count arrivals per fixed window, including empty windows between the first and last
 * arrival so the chart shows gaps honestly. Windows align to the clock (e.g. :00, :15).
 */
export function bucketArrivals(times: readonly string[], minutes: number): Bucket[] {
  const size = minutes * 60_000;
  const stamps = times.map((time) => new Date(time).getTime()).filter((stamp) => Number.isFinite(stamp));
  if (stamps.length === 0) return [];
  const first = Math.floor(Math.min(...stamps) / size) * size;
  const last = Math.floor(Math.max(...stamps) / size) * size;
  const counts = new Map<number, number>();
  for (const stamp of stamps) {
    const start = Math.floor(stamp / size) * size;
    counts.set(start, (counts.get(start) ?? 0) + 1);
  }
  const buckets: Bucket[] = [];
  for (let start = first; start <= last; start += size) {
    buckets.push({ start, count: counts.get(start) ?? 0 });
  }
  return buckets;
}

/** Pick a window so a long event doesn't produce hundreds of bars. */
export function bucketMinutesFor(times: readonly string[]): number {
  const stamps = times.map((time) => new Date(time).getTime()).filter((stamp) => Number.isFinite(stamp));
  if (stamps.length < 2) return 15;
  const spanMinutes = (Math.max(...stamps) - Math.min(...stamps)) / 60_000;
  for (const minutes of [5, 10, 15, 30, 60]) {
    if (spanMinutes / minutes <= 36) return minutes;
  }
  return 120;
}

export interface GroupCount {
  group: string;
  total: number;
  checkedIn: number;
}

export const NO_GROUP = 'No group';

export function countByGroup(guests: readonly { groupLabel: string | null; checkedInAt: string | null }[]): GroupCount[] {
  const groups = new Map<string, GroupCount>();
  for (const guest of guests) {
    const group = guest.groupLabel ?? NO_GROUP;
    const entry = groups.get(group) ?? { group, total: 0, checkedIn: 0 };
    entry.total += 1;
    if (guest.checkedInAt) entry.checkedIn += 1;
    groups.set(group, entry);
  }
  return [...groups.values()].sort((a, b) => b.total - a.total || a.group.localeCompare(b.group));
}

export function percent(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}
