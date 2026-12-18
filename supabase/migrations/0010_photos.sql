-- Phase 2, part 8: photo wall. Checked-in guests upload photos from their phones; nothing
-- shows on the wall until the admin approves it. Additive only.
--
-- Upload flow: request_photo_upload makes a pending row and a path; the phone uploads the
-- (already resized) file to that exact path, which storage accepts only while the row is
-- fresh and unconfirmed; confirm_photo then marks it uploaded for the admin to review.

alter table public.events
  add column photos_status text not null default 'off' check (photos_status in ('off', 'open'));

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  guest_id uuid not null,
  storage_path text not null unique,
  caption text check (caption is null or char_length(caption) <= 120),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  uploaded_at timestamptz,
  reviewed_at timestamptz,
  foreign key (guest_id, event_id) references public.guests (id, event_id) on delete cascade
);
create index photos_event_idx on public.photos (event_id, status, reviewed_at);
create index photos_guest_idx on public.photos (guest_id, created_at);

alter table public.photos enable row level security;
create policy "admin full access" on public.photos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.photos from anon;

-- Public read so the wall can show approved photos; names are random UUIDs, and the admin
-- deletes the file of a rejected photo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-photos', 'event-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Storage checks policies as the uploader (anon), who can't read public.photos.
create or replace function public.photo_upload_allowed(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.photos p
    where p.storage_path = p_name and p.uploaded_at is null and p.created_at > now() - interval '10 minutes'
  )
$$;

create policy "guests upload requested photos" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'event-photos' and public.photo_upload_allowed(name));
create policy "admin deletes photos" on storage.objects
  for delete to authenticated using (bucket_id = 'event-photos' and public.is_admin());

create or replace function public.ping_photos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.ping_wall(coalesce(new.event_id, old.event_id), 'photos');
  return null;
end;
$$;

create trigger photos_ping after update or delete on public.photos
  for each row execute function public.ping_photos();

create or replace function public.photo_guest(p_slug text, p_token text)
returns table (event_id uuid, guest_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_guest_id uuid;
begin
  select * into v_event from public.events e where e.slug = p_slug;
  if not found or v_event.status = 'draft' then
    raise exception 'event_not_found';
  end if;
  select g.id into v_guest_id from public.guests g where g.event_id = v_event.id and g.ticket_token = p_token;
  if v_guest_id is null then
    raise exception 'ticket_unknown';
  end if;
  if not exists (select 1 from public.check_ins c where c.guest_id = v_guest_id) then
    raise exception 'not_checked_in';
  end if;
  if v_event.status <> 'open' or v_event.photos_status <> 'open' then
    raise exception 'photos_closed';
  end if;
  return query select v_event.id, v_guest_id;
end;
$$;

create or replace function public.request_photo_upload(p_slug text, p_token text, p_caption text, p_extension text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_guest_id uuid;
  v_id uuid := gen_random_uuid();
  v_path text;
  v_caption text := nullif(trim(regexp_replace(coalesce(p_caption, ''), '\s+', ' ', 'g')), '');
begin
  select g.event_id, g.guest_id into v_event_id, v_guest_id from public.photo_guest(p_slug, p_token) g;
  if p_extension not in ('jpg', 'png', 'webp') or char_length(v_caption) > 120 then
    raise exception 'photo_invalid';
  end if;
  perform 1 from public.guests g where g.id = v_guest_id for update;
  if exists (
    select 1 from public.photos p where p.guest_id = v_guest_id and p.created_at > now() - interval '10 seconds'
  ) then
    raise exception 'photo_too_soon';
  end if;
  if (select count(*) from public.photos p where p.guest_id = v_guest_id) >= 10 then
    raise exception 'photo_limit';
  end if;
  v_path := v_event_id || '/' || v_id || '.' || p_extension;
  insert into public.photos (id, event_id, guest_id, storage_path, caption)
  values (v_id, v_event_id, v_guest_id, v_path, v_caption);
  return jsonb_build_object('id', v_id, 'path', v_path);
end;
$$;

create or replace function public.confirm_photo(p_slug text, p_token text, p_photo_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_guest_id uuid;
begin
  select g.event_id, g.guest_id into v_event_id, v_guest_id from public.photo_guest(p_slug, p_token) g;
  update public.photos p
  set uploaded_at = now()
  where p.id = p_photo_id and p.guest_id = v_guest_id and p.uploaded_at is null
    and exists (select 1 from storage.objects o where o.bucket_id = 'event-photos' and o.name = p.storage_path);
  if not found then
    raise exception 'photo_not_uploaded';
  end if;
end;
$$;

create or replace function public.guest_photos(p_guest_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'status', p.status) order by p.created_at), '[]'::jsonb)
  from public.photos p
  where p.guest_id = p_guest_id and p.uploaded_at is not null
$$;

create or replace function public.wall_photos(p_event_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('path', t.storage_path, 'caption', t.caption) order by t.reviewed_at desc), '[]'::jsonb)
  from (
    select p.storage_path, p.caption, p.reviewed_at
    from public.photos p
    where p.event_id = p_event_id and p.status = 'approved'
    order by p.reviewed_at desc
    limit 40
  ) t
$$;

revoke execute on function public.ping_photos() from public, anon, authenticated;
revoke execute on function public.photo_guest(text, text) from public, anon, authenticated;
revoke execute on function public.guest_photos(uuid) from public, anon, authenticated;
revoke execute on function public.wall_photos(uuid) from public, anon, authenticated;
revoke execute on function public.photo_upload_allowed(text) from public;
revoke execute on function public.request_photo_upload(text, text, text, text) from public;
revoke execute on function public.confirm_photo(text, text, uuid) from public;
grant execute on function public.photo_upload_allowed(text) to anon, authenticated;
grant execute on function public.request_photo_upload(text, text, text, text) to anon, authenticated;
grant execute on function public.confirm_photo(text, text, uuid) to anon, authenticated;
