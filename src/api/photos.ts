import { isMissingSchema } from './errors';
import { embeddedOne, obj, oneOf, str, strOrNull } from './parse';
import { supabase, unwrap } from './supabase';

export interface PhotoRow {
  id: string;
  path: string;
  caption: string | null;
  status: 'pending' | 'approved' | 'rejected';
  uploadedAt: string;
  guestName: string;
}

export type PhotosResult =
  | { kind: 'ok'; photos: PhotoRow[]; photosStatus: 'off' | 'open'; wallMode: string }
  | { kind: 'unavailable' };

export async function loadPhotos(eventId: string): Promise<PhotosResult> {
  const [photos, event] = await Promise.all([
    supabase
      .from('photos')
      .select('id, storage_path, caption, status, uploaded_at, guests(full_name)')
      .eq('event_id', eventId)
      .not('uploaded_at', 'is', null)
      .order('uploaded_at', { ascending: false }),
    supabase.from('events').select('photos_status, wall_mode').eq('id', eventId).single(),
  ]);
  if ([photos.error, event.error].some((error) => error && isMissingSchema(error))) return { kind: 'unavailable' };
  const eventRow = obj(unwrap(event), 'photo settings');
  return {
    kind: 'ok',
    photosStatus: oneOf(eventRow, 'photos_status', ['off', 'open'] as const),
    wallMode: str(eventRow, 'wall_mode'),
    photos: (unwrap(photos) ?? []).map((row) => {
      const o = obj(row, 'photo');
      const guest = embeddedOne(o.guests, 'photo guest');
      return {
        id: str(o, 'id'),
        path: str(o, 'storage_path'),
        caption: strOrNull(o, 'caption'),
        status: oneOf(o, 'status', ['pending', 'approved', 'rejected'] as const),
        uploadedAt: str(o, 'uploaded_at'),
        guestName: guest ? str(guest, 'full_name') : 'Removed guest',
      };
    }),
  };
}

export async function setPhotosStatus(eventId: string, status: 'off' | 'open'): Promise<void> {
  unwrap(await supabase.from('events').update({ photos_status: status }).eq('id', eventId));
}

export async function approvePhoto(id: string): Promise<void> {
  unwrap(await supabase.from('photos').update({ status: 'approved', reviewed_at: new Date().toISOString() }).eq('id', id));
}

/** Takes the photo off the wall and deletes the file, keeping the record of the rejection. */
export async function rejectPhoto(photo: { id: string; path: string }): Promise<void> {
  unwrap(await supabase.from('photos').update({ status: 'rejected', reviewed_at: new Date().toISOString() }).eq('id', photo.id));
  unwrap(await supabase.storage.from('event-photos').remove([photo.path]));
}
