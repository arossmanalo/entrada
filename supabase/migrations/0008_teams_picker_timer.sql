-- Phase 2, part 6: team maker, random picker and countdown timer. Additive only.

-- ---------------------------------------------------------------------------
-- Teams: the admin's screen splits checked-in guests (src/lib/teams.ts) and saves the
-- split here in one call, so it can be shown again later.
-- ---------------------------------------------------------------------------
create table public.team_splits (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  team_count integer not null check (team_count between 2 and 50),
  created_at timestamptz not null default now(),
  unique (id, event_id)
);

create table public.team_members (
  split_id uuid not null,
  guest_id uuid not null,
  event_id uuid not null,
  team_index integer not null check (team_index between 0 and 49),
  primary key (split_id, guest_id),
  foreign key (split_id, event_id) references public.team_splits (id, event_id) on delete cascade,
  foreign key (guest_id, event_id) references public.guests (id, event_id) on delete cascade
);

alter table public.events
  add column wall_split_id uuid,
  add constraint events_wall_split_fk foreign key (wall_split_id, id)
    references public.team_splits (id, event_id) on delete set null (wall_split_id);

-- ---------------------------------------------------------------------------
-- Picker: a random checked-in guest for a game or a task. Kept as a log.
-- ---------------------------------------------------------------------------
create table public.picks (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  guest_id uuid not null,
  label text check (label is null or char_length(label) <= 80),
  picked_at timestamptz not null default now(),
  foreign key (guest_id, event_id) references public.guests (id, event_id) on delete cascade
);
create index picks_event_idx on public.picks (event_id, picked_at);

-- ---------------------------------------------------------------------------
-- Timer: running when timer_ends_at is set, paused when timer_left_ms is set.
-- ---------------------------------------------------------------------------
alter table public.events
  add column timer_label text check (timer_label is null or char_length(timer_label) <= 80),
  add column timer_seconds integer check (timer_seconds is null or timer_seconds between 1 and 86400),
  add column timer_ends_at timestamptz,
  add column timer_left_ms integer check (timer_left_ms is null or timer_left_ms >= 0),
  add constraint events_timer_state check (timer_ends_at is null or timer_left_ms is null);

alter table public.team_splits enable row level security;
alter table public.team_members enable row level security;
alter table public.picks enable row level security;
create policy "admin full access" on public.team_splits
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin full access" on public.team_members
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin full access" on public.picks
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.team_splits, public.team_members, public.picks from anon;

create or replace function public.ping_extras()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'team_splits' then
    perform public.ping_wall(coalesce(new.event_id, old.event_id), 'teams');
  elsif tg_table_name = 'picks' then
    perform public.ping_wall(new.event_id, 'pick');
  elsif tg_table_name = 'events' then
    if (new.timer_label, new.timer_seconds, new.timer_ends_at, new.timer_left_ms)
       is distinct from (old.timer_label, old.timer_seconds, old.timer_ends_at, old.timer_left_ms) then
      perform public.ping_wall(new.id, 'timer');
    end if;
    if new.wall_split_id is distinct from old.wall_split_id then
      perform public.ping_wall(new.id, 'wall_mode');
    end if;
  end if;
  return null;
end;
$$;

create trigger team_splits_ping after insert or delete on public.team_splits
  for each row execute function public.ping_extras();
create trigger picks_ping after insert on public.picks
  for each row execute function public.ping_extras();
create trigger events_extras_ping after update on public.events
  for each row execute function public.ping_extras();

-- ---------------------------------------------------------------------------
-- Admin functions
-- ---------------------------------------------------------------------------

-- p_teams: [[guest_id, ...], [guest_id, ...], ...], every guest checked in and listed once.
create or replace function public.save_team_split(p_event_id uuid, p_name text, p_teams jsonb)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_name text := trim(coalesce(p_name, ''));
  v_count integer;
  v_listed integer;
  v_valid integer;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  if jsonb_typeof(p_teams) <> 'array' or char_length(v_name) not between 1 and 120 then
    raise exception 'teams_invalid';
  end if;
  v_count := jsonb_array_length(p_teams);
  if v_count not between 2 and 50
     or exists (select 1 from jsonb_array_elements(p_teams) t where jsonb_typeof(t) <> 'array') then
    raise exception 'teams_invalid';
  end if;

  select count(*), count(distinct m.value), count(distinct g.id)
  into v_listed, v_valid, v_count
  from jsonb_array_elements(p_teams) t
  cross join jsonb_array_elements_text(t) m
  left join public.guests g on g.id::text = m.value and g.event_id = p_event_id
    and exists (select 1 from public.check_ins c where c.guest_id = g.id);
  if v_listed = 0 or v_listed <> v_valid or v_listed <> v_count then
    raise exception 'teams_invalid';
  end if;

  insert into public.team_splits (event_id, name, team_count)
  values (p_event_id, v_name, jsonb_array_length(p_teams))
  returning id into v_id;
  insert into public.team_members (split_id, guest_id, event_id, team_index)
  select v_id, m.value::uuid, p_event_id, (t.idx - 1)::integer
  from jsonb_array_elements(p_teams) with ordinality as t(team, idx)
  cross join jsonb_array_elements_text(t.team) m;
  return v_id;
end;
$$;

-- Pick a random checked-in guest; optionally leave out anyone picked before at this event.
create or replace function public.pick_guest(p_event_id uuid, p_label text, p_exclude_picked boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_pool uuid[];
  v_guest public.guests%rowtype;
  v_guest_id uuid;
  v_label text := nullif(trim(coalesce(p_label, '')), '');
  v_pick_id uuid;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  if char_length(v_label) > 80 then
    raise exception 'pick_label_invalid';
  end if;
  select coalesce(array_agg(g.id order by g.id), '{}') into v_pool
  from public.guests g
  join public.check_ins c on c.guest_id = g.id
  where g.event_id = p_event_id
    and (not p_exclude_picked or not exists (select 1 from public.picks p where p.guest_id = g.id));
  if coalesce(array_length(v_pool, 1), 0) = 0 then
    raise exception 'pool_empty';
  end if;
  -- Roll once: a volatile call in the WHERE clause would roll again for every row.
  v_guest_id := v_pool[public.random_index(array_length(v_pool, 1)) + 1];
  select * into v_guest from public.guests where id = v_guest_id;
  insert into public.picks (event_id, guest_id, label) values (p_event_id, v_guest.id, v_label)
  returning id into v_pick_id;
  return jsonb_build_object('pick_id', v_pick_id, 'full_name', v_guest.full_name, 'pool_size', array_length(v_pool, 1));
end;
$$;

-- start (with seconds and label), pause, resume, reset. The server's clock is the only clock.
create or replace function public.timer_control(p_event_id uuid, p_action text, p_seconds integer default null, p_label text default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  select * into v_event from public.events where id = p_event_id for update;
  if not found then
    raise exception 'event_not_found';
  end if;
  if p_action = 'start' then
    if p_seconds is null or p_seconds not between 1 and 86400 or char_length(coalesce(p_label, '')) > 80 then
      raise exception 'timer_invalid';
    end if;
    update public.events
    set timer_seconds = p_seconds, timer_label = nullif(trim(coalesce(p_label, '')), ''),
        timer_ends_at = now() + make_interval(secs => p_seconds), timer_left_ms = null
    where id = p_event_id;
  elsif p_action = 'pause' then
    if v_event.timer_ends_at is null then
      return;
    end if;
    update public.events
    set timer_left_ms = greatest(0, (extract(epoch from v_event.timer_ends_at - now()) * 1000)::integer),
        timer_ends_at = null
    where id = p_event_id;
  elsif p_action = 'resume' then
    if v_event.timer_left_ms is null then
      return;
    end if;
    update public.events
    set timer_ends_at = now() + make_interval(secs => v_event.timer_left_ms / 1000.0), timer_left_ms = null
    where id = p_event_id;
  elsif p_action = 'reset' then
    update public.events
    set timer_seconds = null, timer_label = null, timer_ends_at = null, timer_left_ms = null
    where id = p_event_id;
  else
    raise exception 'timer_invalid';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- What phones and the wall see (wired up in 0012)
-- ---------------------------------------------------------------------------

-- The guest's team in the newest split they're in; teammates as "Maria S.".
create or replace function public.guest_team(p_guest_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'split', s.name,
    'team', m.team_index + 1,
    'teammates', coalesce((
      select jsonb_agg(public.display_name(g.full_name) order by g.full_name)
      from public.team_members o join public.guests g on g.id = o.guest_id
      where o.split_id = s.id and o.team_index = m.team_index and o.guest_id <> p_guest_id
    ), '[]'::jsonb)
  )
  from public.team_members m
  join public.team_splits s on s.id = m.split_id
  where m.guest_id = p_guest_id
  order by s.created_at desc
  limit 1
$$;

create or replace function public.wall_teams(p_split_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', s.name,
    'teams', (
      select jsonb_agg(coalesce((
        select jsonb_agg(public.display_name(g.full_name) order by g.full_name)
        from public.team_members m join public.guests g on g.id = m.guest_id
        where m.split_id = s.id and m.team_index = i
      ), '[]'::jsonb) order by i)
      from generate_series(0, s.team_count - 1) i
    )
  )
  from public.team_splits s
  where s.id = p_split_id
$$;

-- The newest pick, with other names for the reveal animation.
create or replace function public.wall_pick(p_event_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'label', p.label,
    'full_name', g.full_name,
    'picked_at', p.picked_at,
    'sample_names', coalesce((
      select jsonb_agg(s.full_name) from (
        select o.full_name from public.guests o
        join public.check_ins c on c.guest_id = o.id
        where o.event_id = p_event_id and o.id <> g.id
        order by o.id
        limit 40
      ) s
    ), '[]'::jsonb)
  )
  from public.picks p
  join public.guests g on g.id = p.guest_id
  where p.event_id = p_event_id
  order by p.picked_at desc
  limit 1
$$;

create or replace function public.wall_timer(p_event_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'label', e.timer_label,
    'seconds', e.timer_seconds,
    'running', e.timer_ends_at is not null,
    'seconds_left', case
      when e.timer_ends_at is not null then greatest(0, extract(epoch from e.timer_ends_at - now()))::numeric(9, 1)
      else (e.timer_left_ms / 1000.0)::numeric(9, 1)
    end
  )
  from public.events e
  where e.id = p_event_id and e.timer_seconds is not null
$$;

revoke execute on function public.ping_extras() from public, anon, authenticated;
revoke execute on function public.guest_team(uuid) from public, anon, authenticated;
revoke execute on function public.wall_teams(uuid) from public, anon, authenticated;
revoke execute on function public.wall_pick(uuid) from public, anon, authenticated;
revoke execute on function public.wall_timer(uuid) from public, anon;
revoke execute on function public.save_team_split(uuid, text, jsonb) from public, anon;
revoke execute on function public.pick_guest(uuid, text, boolean) from public, anon;
revoke execute on function public.timer_control(uuid, text, integer, text) from public, anon;
grant execute on function public.wall_timer(uuid) to authenticated;
grant execute on function public.save_team_split(uuid, text, jsonb) to authenticated;
grant execute on function public.pick_guest(uuid, text, boolean) to authenticated;
grant execute on function public.timer_control(uuid, text, integer, text) to authenticated;
