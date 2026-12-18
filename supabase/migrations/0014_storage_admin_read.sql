-- Supabase Storage deletes a file only if the caller may also select it; without a select
-- policy, remove() returns success and deletes nothing. Let the admin see the event files
-- so taking down a photo, or replacing a logo, really removes the old file.

create policy "admin reads event files" on storage.objects
  for select to authenticated
  using (bucket_id in ('event-assets', 'event-photos') and public.is_admin());
