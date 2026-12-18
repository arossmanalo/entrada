-- Entrada: events, guests, check-ins, prizes, draws.
-- Anonymous visitors get no table access; they only call the security-definer functions below.

create extension if not exists unaccent with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Mirrors normalizeName() in src/lib/names/normalize.ts.
create or replace function public.normalize_name(p_name text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select trim(regexp_replace(lower(extensions.unaccent('extensions.unaccent'::regdictionary, p_name)), '\s+', ' ', 'g'))
$$;

create or replace function public.first_name(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select split_part(trim(regexp_replace(p_name, '\s+', ' ', 'g')), ' ', 1)
$$;

-- Admins are listed explicitly, so a stray sign-up never gets access even if
-- email sign-ups are left on in the Supabase dashboard.
create table public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid())
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]([a-z0-9-]{0,58}[a-z0-9])?$'),
  name text not null check (char_length(name) between 1 and 120),
  starts_at timestamptz,
  venue text check (char_length(venue) <= 160),
  timezone text not null default 'Asia/Manila',
  status text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  theme jsonb not null default '{}'::jsonb,
  logo_path text,
  banner_path text,
  self_checkin_enabled boolean not null default true,
  exclude_previous_winners boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.guests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 120),
  name_key text generated always as (public.normalize_name(full_name)) stored,
  email text check (email is null or char_length(email) <= 254),
  group_label text check (group_label is null or char_length(group_label) <= 80),
  -- 128 random bits; the ticket QR carries only this.
  ticket_token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  source text not null check (source in ('imported', 'walk_in', 'self')),
  created_at timestamptz not null default now(),
  unique (id, event_id)
);
create index guests_event_name_idx on public.guests (event_id, name_key);
create index guests_event_email_idx on public.guests (event_id, lower(email));

create table public.check_ins (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  guest_id uuid not null unique,
  method text not null check (method in ('qr_ticket', 'self', 'staff')),
  checked_in_at timestamptz not null default now(),
  foreign key (guest_id, event_id) references public.guests (id, event_id) on delete cascade
);
create index check_ins_event_idx on public.check_ins (event_id, checked_in_at);

create table public.prizes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 500),
  quantity integer not null default 1 check (quantity > 0 and quantity <= 1000),
  sort_order integer not null default 0,
  -- Only guests in this group can win it; null means everyone.
  group_label text,
  -- Reveal animation id, or 'shuffle' for a random one each draw.
  animation text not null default 'shuffle',
  image_path text,
  created_at timestamptz not null default now(),
  unique (id, event_id)
);
create index prizes_event_idx on public.prizes (event_id, sort_order);

create table public.draws (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  prize_id uuid not null,
  guest_id uuid not null,
  animation text not null,
  drawn_at timestamptz not null default now(),
  status text not null default 'won' check (status in ('won', 'claimed', 'forfeited')),
  forfeited_at timestamptz,
  foreign key (prize_id, event_id) references public.prizes (id, event_id) on delete cascade,
  foreign key (guest_id, event_id) references public.guests (id, event_id) on delete cascade
);
create index draws_event_idx on public.draws (event_id, drawn_at);
create index draws_prize_idx on public.draws (prize_id);

-- ---------------------------------------------------------------------------
-- Row-level security: the admin can do everything; anon can do nothing directly.
-- ---------------------------------------------------------------------------

alter table public.app_admins enable row level security;
alter table public.events enable row level security;
alter table public.guests enable row level security;
alter table public.check_ins enable row level security;
alter table public.prizes enable row level security;
alter table public.draws enable row level security;

revoke all on public.app_admins, public.events, public.guests, public.check_ins, public.prizes, public.draws from anon;

create policy "admin reads own row" on public.app_admins
  for select to authenticated using (user_id = auth.uid());

create policy "admin full access" on public.events
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin full access" on public.guests
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin full access" on public.check_ins
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin full access" on public.prizes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin full access" on public.draws
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Live updates
-- ---------------------------------------------------------------------------

-- Admin dashboard listens to row changes (RLS applies to these).
alter publication supabase_realtime add table public.check_ins, public.draws;

-- The welcome wall listens on a public broadcast topic that carries first names only.
create or replace function public.broadcast_check_in()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text;
  v_first text;
  v_count integer;
begin
  select e.slug into v_slug from public.events e where e.id = new.event_id;
  select public.first_name(g.full_name) into v_first from public.guests g where g.id = new.guest_id;
  select count(*) into v_count from public.check_ins c where c.event_id = new.event_id;
  begin
    perform realtime.send(
      jsonb_build_object('first_name', v_first, 'count', v_count, 'at', new.checked_in_at),
      'check_in',
      'wall:' || v_slug,
      false
    );
  exception when others then
    -- A broadcast failure must never undo a check-in; the wall also polls the count.
    raise warning 'wall broadcast failed: %', sqlerrm;
  end;
  return new;
end;
$$;

create trigger check_ins_broadcast
  after insert on public.check_ins
  for each row execute function public.broadcast_check_in();

-- ---------------------------------------------------------------------------
-- Public functions (callable by anon)
-- ---------------------------------------------------------------------------

-- Event header for public screens. Draft events are invisible.
create or replace function public.public_event(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', e.name,
    'slug', e.slug,
    'starts_at', e.starts_at,
    'venue', e.venue,
    'timezone', e.timezone,
    'status', e.status,
    'theme', e.theme,
    'logo_path', e.logo_path,
    'banner_path', e.banner_path,
    'self_checkin_enabled', e.self_checkin_enabled,
    'checked_in_count', (select count(*) from public.check_ins c where c.event_id = e.id)
  )
  from public.events e
  where e.slug = p_slug and e.status <> 'draft'
$$;

-- Latest arrivals for the wall, first names only.
create or replace function public.public_recent_arrivals(p_slug text, p_limit integer default 12)
returns table (first_name text, checked_in_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select public.first_name(g.full_name), c.checked_in_at
  from public.check_ins c
  join public.guests g on g.id = c.guest_id
  join public.events e on e.id = c.event_id
  where e.slug = p_slug and e.status <> 'draft'
  order by c.checked_in_at desc
  limit least(greatest(p_limit, 1), 50)
$$;

-- Self check-in from the public form. Matches a pre-registered guest by email, then by
-- name; otherwise registers a walk-in. Idempotent: a second submit reports "already in".
-- The ticket token is returned only for a guest created here, so typing someone else's
-- name never hands out their ticket.
create or replace function public.self_check_in(p_slug text, p_full_name text, p_email text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_name text := trim(regexp_replace(coalesce(p_full_name, ''), '\s+', ' ', 'g'));
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_guest_id uuid;
  v_token text;
  v_created boolean := false;
  v_inserted integer;
  v_recent integer;
begin
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'name_invalid' using hint = 'Enter your full name.';
  end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$') then
    raise exception 'email_invalid' using hint = 'Check the email address.';
  end if;

  select * into v_event from public.events where slug = p_slug;
  if not found or v_event.status = 'draft' then
    raise exception 'event_not_found';
  end if;
  if v_event.status <> 'open' or not v_event.self_checkin_enabled then
    raise exception 'checkin_closed';
  end if;

  if v_email is not null then
    select g.id into v_guest_id
    from public.guests g
    where g.event_id = v_event.id and lower(g.email) = v_email
    order by g.created_at
    limit 1;
  end if;

  if v_guest_id is null then
    -- Same name twice on the list: take one not yet checked in.
    select g.id into v_guest_id
    from public.guests g
    left join public.check_ins c on c.guest_id = g.id
    where g.event_id = v_event.id and g.name_key = public.normalize_name(v_name)
    order by (c.id is not null), g.created_at
    limit 1;
  end if;

  if v_guest_id is null then
    select count(*) into v_recent
    from public.guests g
    where g.event_id = v_event.id and g.source = 'self' and g.created_at > now() - interval '1 minute';
    if v_recent >= 120 then
      raise exception 'rate_limited' using hint = 'Too many sign-ins at once. Try again in a minute.';
    end if;

    insert into public.guests (event_id, full_name, email, source)
    values (v_event.id, v_name, v_email, 'self')
    returning id, ticket_token into v_guest_id, v_token;
    v_created := true;
  end if;

  insert into public.check_ins (event_id, guest_id, method)
  values (v_event.id, v_guest_id, 'self')
  on conflict (guest_id) do nothing;
  get diagnostics v_inserted = row_count;

  return jsonb_build_object(
    'first_name', (select public.first_name(full_name) from public.guests where id = v_guest_id),
    'already_checked_in', v_inserted = 0,
    'registered_now', v_created,
    'ticket_token', v_token
  );
end;
$$;

-- A guest's own ticket page (the token is the secret).
create or replace function public.public_ticket(p_slug text, p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'full_name', g.full_name,
    'group_label', g.group_label,
    'ticket_token', g.ticket_token,
    'checked_in_at', c.checked_in_at
  )
  from public.guests g
  join public.events e on e.id = g.event_id
  left join public.check_ins c on c.guest_id = g.id
  where e.slug = p_slug and e.status <> 'draft' and g.ticket_token = p_token
$$;

-- ---------------------------------------------------------------------------
-- Admin functions
-- ---------------------------------------------------------------------------

-- Door scanner: check in the guest holding this ticket. Idempotent.
create or replace function public.ticket_check_in(p_event_id uuid, p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_guest public.guests%rowtype;
  v_checked_in_at timestamptz;
  v_inserted integer;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;

  select * into v_guest from public.guests where ticket_token = p_token;
  if not found then
    raise exception 'ticket_unknown';
  end if;
  if v_guest.event_id <> p_event_id then
    raise exception 'ticket_other_event';
  end if;

  insert into public.check_ins (event_id, guest_id, method)
  values (v_guest.event_id, v_guest.id, 'qr_ticket')
  on conflict (guest_id) do nothing;
  get diagnostics v_inserted = row_count;

  select checked_in_at into v_checked_in_at from public.check_ins where guest_id = v_guest.id;

  return jsonb_build_object(
    'guest_id', v_guest.id,
    'full_name', v_guest.full_name,
    'group_label', v_guest.group_label,
    'already_checked_in', v_inserted = 0,
    'checked_in_at', v_checked_in_at
  );
end;
$$;

-- Pick a winner for a prize, in one transaction, with the event row locked so two draws
-- (double click, two tabs) can never exceed the quantity or pick the same person twice.
-- Mirrors eligibleGuestIds() in src/lib/raffle/eligibility.ts; this is the authority.
create or replace function public.draw_winner(p_prize_id uuid, p_animation text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_prize public.prizes%rowtype;
  v_event public.events%rowtype;
  v_remaining integer;
  v_pool uuid[];
  v_pool_size integer;
  v_pick integer;
  v_guest public.guests%rowtype;
  v_draw_id uuid;
  v_sample text[];
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  if p_animation is null or char_length(p_animation) > 40 then
    raise exception 'animation_invalid';
  end if;

  select * into v_prize from public.prizes where id = p_prize_id;
  if not found then
    raise exception 'prize_not_found';
  end if;
  select * into v_event from public.events where id = v_prize.event_id for update;

  select v_prize.quantity - count(*) into v_remaining
  from public.draws d
  where d.prize_id = v_prize.id and d.status <> 'forfeited';
  if v_remaining <= 0 then
    raise exception 'prize_exhausted';
  end if;

  select coalesce(array_agg(g.id order by g.id), '{}') into v_pool
  from public.guests g
  join public.check_ins c on c.guest_id = g.id
  where g.event_id = v_event.id
    and (v_prize.group_label is null or g.group_label = v_prize.group_label)
    and not exists (
      select 1 from public.draws d
      where d.guest_id = g.id and d.prize_id = v_prize.id and d.status = 'forfeited'
    )
    and (
      not v_event.exclude_previous_winners
      or not exists (select 1 from public.draws d where d.guest_id = g.id and d.status <> 'forfeited')
    );

  v_pool_size := coalesce(array_length(v_pool, 1), 0);
  if v_pool_size = 0 then
    raise exception 'pool_empty';
  end if;

  -- Uniform pick from cryptographic randomness (modulo bias is below 1 in 10^5 for any real event).
  v_pick := (('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % v_pool_size)::integer;
  select * into v_guest from public.guests where id = v_pool[v_pick + 1];

  insert into public.draws (event_id, prize_id, guest_id, animation)
  values (v_event.id, v_prize.id, v_guest.id, p_animation)
  returning id into v_draw_id;

  -- Other names to fill the reels and wheels; decoration only.
  select coalesce(array_agg(full_name), '{}') into v_sample
  from (
    select g.full_name
    from public.guests g
    join public.check_ins c on c.guest_id = g.id
    where g.event_id = v_event.id and g.id <> v_guest.id
    order by random()
    limit 40
  ) s;

  return jsonb_build_object(
    'draw_id', v_draw_id,
    'guest_id', v_guest.id,
    'full_name', v_guest.full_name,
    'group_label', v_guest.group_label,
    'pool_size', v_pool_size,
    'sample_names', to_jsonb(v_sample)
  );
end;
$$;

-- No-show: keep the record, free the prize slot.
create or replace function public.forfeit_draw(p_draw_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  update public.draws
  set status = 'forfeited', forfeited_at = now()
  where id = p_draw_id and status = 'won';
  if not found then
    raise exception 'draw_not_forfeitable';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon;
grant execute on function public.public_event(text) to anon, authenticated;
grant execute on function public.public_recent_arrivals(text, integer) to anon, authenticated;
grant execute on function public.self_check_in(text, text, text) to anon, authenticated;
grant execute on function public.public_ticket(text, text) to anon, authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.normalize_name(text) to authenticated;
grant execute on function public.first_name(text) to authenticated;
grant execute on function public.ticket_check_in(uuid, text) to authenticated;
grant execute on function public.draw_winner(uuid, text) to authenticated;
grant execute on function public.forfeit_draw(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Storage for logos, banners and prize images (public read, admin write)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-assets', 'event-assets', true, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do nothing;

create policy "admin uploads event assets" on storage.objects
  for insert to authenticated with check (bucket_id = 'event-assets' and public.is_admin());
create policy "admin updates event assets" on storage.objects
  for update to authenticated using (bucket_id = 'event-assets' and public.is_admin());
create policy "admin deletes event assets" on storage.objects
  for delete to authenticated using (bucket_id = 'event-assets' and public.is_admin());
