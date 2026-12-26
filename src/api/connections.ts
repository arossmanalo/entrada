import { num } from './parse';
import { supabase, unwrap } from './supabase';

/** What Supabase's free plan allows at once, for the whole project. Change it with the plan. */
export const CONNECTION_LIMIT = 200;

/** The database forgets a page 75 seconds after its last report (migration 0023). */
const REPORT_MS = 30_000;
const FIRST_REPORT_MS = 2_000;

/** Older phones have no crypto.randomUUID; a uuid without its dashes is one to the database. */
function newPageId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

let counted = false;

/** Lets the host see this page among the live connections for as long as it has one. */
export function countThisPage(): void {
  if (counted) return;
  counted = true;
  const page = newPageId();
  const report = async () => {
    if (!supabase.realtime.isConnected()) return;
    // Its error is left alone: a guest can do nothing about it, and the next report is soon.
    await supabase.rpc('page_alive', { p_page: page });
  };
  // Spread out, so a room that connects at once doesn't report at once.
  setTimeout(() => {
    void report();
    setInterval(() => void report(), REPORT_MS);
  }, FIRST_REPORT_MS + Math.random() * FIRST_REPORT_MS);
}

/** How many pages are connected right now, across every event. */
export async function countConnections(): Promise<number> {
  const count: unknown = unwrap(await supabase.rpc('live_page_count'));
  return num({ count }, 'count');
}
