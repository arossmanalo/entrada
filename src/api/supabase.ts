import { createClient } from '@supabase/supabase-js';

function envString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

const url = envString(import.meta.env.VITE_SUPABASE_URL);
// Supabase now calls the browser key "publishable"; older projects call it "anon".
const anonKey =
  envString(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) || envString(import.meta.env.VITE_SUPABASE_ANON_KEY);

export const supabaseConfigured = url.startsWith('http') && anonKey.length > 0;

/** When the env is missing the app shows setup steps instead of calling this client. */
export const supabase = createClient(
  supabaseConfigured ? url : 'http://localhost:54321',
  supabaseConfigured ? anonKey : 'not-configured',
);

/** Throw a Supabase error so callers can use one try/catch path. */
export function unwrap<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data;
}

/** PostgREST returns at most 1000 rows per request; read the rest in pages. */
export async function fetchAllPages<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const pageSize = 1000;
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const result = await page(from, from + pageSize - 1);
    if (result.error) throw result.error;
    const batch = result.data ?? [];
    rows.push(...batch);
    if (batch.length < pageSize) return rows;
  }
}
