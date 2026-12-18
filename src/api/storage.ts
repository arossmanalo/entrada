import { supabase, unwrap } from './supabase';

const BUCKET = 'event-assets';
export const MAX_ASSET_BYTES = 5 * 1024 * 1024;
export const ASSET_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

export function assetProblem(file: File): string | null {
  if (!ASSET_TYPES.includes(file.type)) return 'Use a PNG, JPG, WebP or SVG image.';
  if (file.size > MAX_ASSET_BYTES) return 'That image is larger than 5 MB. Export a smaller version.';
  return null;
}

/** Upload under a fresh name so browsers never show a cached old logo. */
export async function uploadAsset(eventId: string, kind: 'logo' | 'banner' | 'prize', file: File): Promise<string> {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? 'png';
  const path = `${eventId}/${kind}-${crypto.randomUUID()}.${extension}`;
  unwrap(await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false }));
  return path;
}

export async function removeAsset(path: string): Promise<void> {
  const removed = unwrap(await supabase.storage.from(BUCKET).remove([path]));
  if (!removed || removed.length === 0) {
    throw new Error('The old image could not be deleted. Run supabase/migrations/0014_storage_admin_read.sql, then try again.');
  }
}

export function assetUrl(path: string | null): string | null {
  if (!path) return null;
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
