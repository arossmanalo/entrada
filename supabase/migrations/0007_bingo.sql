-- Phase 2, part 5: event bingo. Each checked-in guest gets a 75-ball card made by the
-- server; the host calls numbers drawn by the server; a guest presses BINGO and the server
-- checks the card against the calls. Every valid claim is kept, in order. Additive only.

create table public.bingo_games (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  status text not null default 'draft' check (status in ('draft', 'live', 'finished')),
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, event_id)
);
create unique index bingo_games_one_live on public.bingo_games (event_id) where status = 'live';

-- 25 cells, row by row; 0 is the free centre square.
create table public.bingo_cards (
  game_id uuid not null,
  guest_id uuid not null,
  event_id uuid not null,
  numbers integer[] not null check (array_length(numbers, 1) = 25),
  created_at timestamptz not null default now(),
  primary key (game_id, guest_id),
  foreign key (game_id, event_id) references public.bingo_games (id, event_id) on delete cascade,
  foreign key (guest_id, event_id) references public.guests (id, event_id) on delete cascade
);

create table public.bingo_calls (
  game_id uuid not null references public.bingo_games (id) on delete cascade,
  number integer not null check (number between 1 and 75),
  called_at timestamptz not null default now(),
  primary key (game_id, number)
);

create table public.bingo_wins (
  game_id uuid not null,
  guest_id uuid not null,
  event_id uuid not null,
  claimed_at timestamptz not null default clock_timestamp(),
  primary key (game_id, guest_id),
  foreign key (game_id, guest_id) references public.bingo_cards (game_id, guest_id) on delete cascade
);

alter table public.bingo_games enable row level security;
alter table public.bingo_cards enable row level security;
alter table public.bingo_calls enable row level security;
alter table public.bingo_wins enable row level security;
create policy "admin full access" on public.bingo_games
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin full access" on public.bingo_cards
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin full access" on public.bingo_calls
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin full access" on public.bingo_wins
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.bingo_games, public.bingo_cards, public.bingo_calls, public.bingo_wins from anon;

-- Phones and the wall all listen for 'bingo': a call changes every card's marks.
create or replace function public.ping_bingo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'bingo_calls' then
    perform public.ping_wall(
      (select g.event_id from public.bingo_games g where g.id = coalesce(new.game_id, old.game_id)), 'bingo');
  else
    perform public.ping_wall(coalesce(new.event_id, old.event_id), 'bingo');
  end if;
  return null;
end;
$$;

create trigger bingo_games_ping after insert or update or delete on public.bingo_games
  for each row execute function public.ping_bingo();
create trigger bingo_calls_ping after insert or delete on public.bingo_calls
  for each row execute function public.ping_bingo();
create trigger bingo_wins_ping after insert on public.bingo_wins
  for each row execute function public.ping_bingo();

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Uniform index in [0, n) from cryptographic randomness.
create or replace function public.random_index(p_n integer)
returns integer
language sql
volatile
set search_path = ''
as $$
  select (('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % p_n)::integer
$$;

-- B 1-15, I 16-30, N 31-45, G 46-60, O 61-75; five different numbers per column, free centre.
create or replace function public.bingo_new_card()
returns integer[]
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_card integer[] := array_fill(0, array[25]);
  v_column integer[];
  c integer;
  r integer;
begin
  for c in 0..4 loop
    select array_agg(n) into v_column
    from (select n from generate_series(c * 15 + 1, c * 15 + 15) n order by random() limit 5) s;
    for r in 0..4 loop
      v_card[r * 5 + c + 1] := v_column[r + 1];
    end loop;
  end loop;
  v_card[13] := 0;
  return v_card;
end;
$$;

-- A full row, column or diagonal, counting the free centre.
create or replace function public.bingo_has_line(p_card integer[], p_called integer[])
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  i integer;
  j integer;
  v_row boolean;
  v_col boolean;
  v_d1 boolean := true;
  v_d2 boolean := true;
begin
  for i in 0..4 loop
    v_row := true;
    v_col := true;
    for j in 0..4 loop
      v_row := v_row and (p_card[i * 5 + j + 1] = 0 or p_card[i * 5 + j + 1] = any (p_called));
      v_col := v_col and (p_card[j * 5 + i + 1] = 0 or p_card[j * 5 + i + 1] = any (p_called));
    end loop;
    if v_row or v_col then
      return true;
    end if;
    v_d1 := v_d1 and (p_card[i * 5 + i + 1] = 0 or p_card[i * 5 + i + 1] = any (p_called));
    v_d2 := v_d2 and (p_card[i * 5 + (4 - i) + 1] = 0 or p_card[i * 5 + (4 - i) + 1] = any (p_called));
  end loop;
  return v_d1 or v_d2;
end;
$$;

-- The game to show: the live one, else one that finished in the last hour.
create or replace function public.current_bingo(p_event_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select g.id
  from public.bingo_games g
  where g.event_id = p_event_id
    and (g.status = 'live' or (g.status = 'finished' and g.finished_at > now() - interval '1 hour'))
  order by (g.status = 'live') desc, g.finished_at desc nulls last
  limit 1
$$;

create or replace function public.bingo_called(p_game_id uuid)
returns integer[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(c.number order by c.called_at, c.number), '{}')
  from public.bingo_calls c
  where c.game_id = p_game_id
$$;

-- ---------------------------------------------------------------------------
-- Host
-- ---------------------------------------------------------------------------

create or replace function public.bingo_control(p_game_id uuid, p_action text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_game public.bingo_games%rowtype;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  select * into v_game from public.bingo_games where id = p_game_id for update;
  if not found then
    raise exception 'bingo_not_found';
  end if;

  if p_action = 'start' then
    if v_game.status = 'live' then
      return;
    end if;
    if v_game.status <> 'draft' then
      raise exception 'bingo_step_changed';
    end if;
    begin
      update public.bingo_games set status = 'live', started_at = now() where id = p_game_id;
    exception when unique_violation then
      raise exception 'bingo_already_live';
    end;
  elsif p_action = 'finish' then
    if v_game.status = 'finished' then
      return;
    end if;
    if v_game.status <> 'live' then
      raise exception 'bingo_step_changed';
    end if;
    update public.bingo_games set status = 'finished', finished_at = now() where id = p_game_id;
  elsif p_action = 'reset' then
    delete from public.bingo_calls where game_id = p_game_id;
    delete from public.bingo_cards where game_id = p_game_id;
    update public.bingo_games set status = 'draft', started_at = null, finished_at = null where id = p_game_id;
  else
    raise exception 'bingo_step_changed';
  end if;
end;
$$;

-- Call the next number. p_expected_count is how many calls the host's screen shows, so a
-- double click calls one number, not two.
create or replace function public.bingo_call(p_game_id uuid, p_expected_count integer)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_game public.bingo_games%rowtype;
  v_called integer[];
  v_left integer[];
  v_number integer;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  select * into v_game from public.bingo_games where id = p_game_id for update;
  if not found then
    raise exception 'bingo_not_found';
  end if;
  if v_game.status <> 'live' then
    raise exception 'bingo_not_live';
  end if;
  v_called := public.bingo_called(p_game_id);
  if coalesce(array_length(v_called, 1), 0) = p_expected_count + 1 then
    return v_called[array_length(v_called, 1)];
  end if;
  if coalesce(array_length(v_called, 1), 0) <> p_expected_count then
    raise exception 'bingo_step_changed';
  end if;
  select coalesce(array_agg(n order by n), '{}') into v_left
  from generate_series(1, 75) n
  where not n = any (v_called);
  if coalesce(array_length(v_left, 1), 0) = 0 then
    raise exception 'bingo_all_called';
  end if;
  v_number := v_left[public.random_index(array_length(v_left, 1)) + 1];
  insert into public.bingo_calls (game_id, number) values (p_game_id, v_number);
  return v_number;
end;
$$;

create or replace function public.admin_bingo_state(p_game_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  return jsonb_build_object(
    'called', to_jsonb(public.bingo_called(p_game_id)),
    'players', (select count(*) from public.bingo_cards c where c.game_id = p_game_id),
    'winners', coalesce((
      select jsonb_agg(jsonb_build_object('name', g.full_name, 'claimed_at', w.claimed_at) order by w.claimed_at)
      from public.bingo_wins w
      join public.guests g on g.id = w.guest_id
      where w.game_id = p_game_id
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Guests and the wall
-- ---------------------------------------------------------------------------

-- The guest's bingo: their card (made the first time they look while the game is live),
-- the calls so far and the winners. Null when there's no game to show.
create or replace function public.hub_bingo(p_slug text, p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_guest_id uuid;
  v_game public.bingo_games%rowtype;
  v_card integer[];
begin
  select * into v_event from public.events where slug = p_slug;
  if not found or v_event.status <> 'open' then
    return null;
  end if;
  select g.id into v_guest_id
  from public.guests g
  join public.check_ins c on c.guest_id = g.id
  where g.event_id = v_event.id and g.ticket_token = p_token;
  if v_guest_id is null then
    return null;
  end if;
  select * into v_game from public.bingo_games where id = public.current_bingo(v_event.id);
  if not found then
    return null;
  end if;

  select c.numbers into v_card from public.bingo_cards c where c.game_id = v_game.id and c.guest_id = v_guest_id;
  if v_card is null and v_game.status = 'live' then
    insert into public.bingo_cards (game_id, guest_id, event_id, numbers)
    values (v_game.id, v_guest_id, v_event.id, public.bingo_new_card())
    on conflict (game_id, guest_id) do nothing;
    select c.numbers into v_card from public.bingo_cards c where c.game_id = v_game.id and c.guest_id = v_guest_id;
  end if;

  return jsonb_build_object(
    'id', v_game.id,
    'title', v_game.title,
    'status', v_game.status,
    'card', to_jsonb(v_card),
    'called', to_jsonb(public.bingo_called(v_game.id)),
    'my_place', (
      select t.place from (
        select w.guest_id, row_number() over (order by w.claimed_at) as place
        from public.bingo_wins w where w.game_id = v_game.id
      ) t where t.guest_id = v_guest_id
    ),
    'winners', coalesce((
      select jsonb_agg(public.display_name(g.full_name) order by w.claimed_at)
      from public.bingo_wins w join public.guests g on g.id = w.guest_id
      where w.game_id = v_game.id
    ), '[]'::jsonb)
  );
end;
$$;

-- Press BINGO. The server checks the card against the calls; a guest who already won gets
-- their place back.
create or replace function public.claim_bingo(p_slug text, p_token text, p_game_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_guest_id uuid;
  v_game public.bingo_games%rowtype;
  v_card integer[];
  v_place integer;
begin
  select * into v_event from public.events where slug = p_slug;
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
  -- Lock the game so two claims at once get distinct places.
  select * into v_game from public.bingo_games where id = p_game_id and event_id = v_event.id for update;
  if not found or v_game.status <> 'live' or v_event.status <> 'open' then
    raise exception 'bingo_not_live';
  end if;
  select c.numbers into v_card from public.bingo_cards c where c.game_id = p_game_id and c.guest_id = v_guest_id;
  if v_card is null then
    raise exception 'bingo_no_card';
  end if;

  if not exists (select 1 from public.bingo_wins w where w.game_id = p_game_id and w.guest_id = v_guest_id) then
    if not public.bingo_has_line(v_card, public.bingo_called(p_game_id)) then
      raise exception 'bingo_not_yet';
    end if;
    insert into public.bingo_wins (game_id, guest_id, event_id) values (p_game_id, v_guest_id, v_event.id);
  end if;
  select t.place into v_place from (
    select w.guest_id, row_number() over (order by w.claimed_at) as place
    from public.bingo_wins w where w.game_id = p_game_id
  ) t where t.guest_id = v_guest_id;
  return jsonb_build_object('place', v_place);
end;
$$;

create or replace function public.wall_bingo(p_event_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'title', g.title,
    'status', g.status,
    'called', to_jsonb(public.bingo_called(g.id)),
    'winners', coalesce((
      select jsonb_agg(public.display_name(gu.full_name) order by w.claimed_at)
      from public.bingo_wins w join public.guests gu on gu.id = w.guest_id
      where w.game_id = g.id
    ), '[]'::jsonb)
  )
  from public.bingo_games g
  where g.id = public.current_bingo(p_event_id)
$$;

revoke execute on function public.ping_bingo() from public, anon, authenticated;
revoke execute on function public.random_index(integer) from public, anon, authenticated;
revoke execute on function public.bingo_new_card() from public, anon, authenticated;
revoke execute on function public.bingo_has_line(integer[], integer[]) from public, anon, authenticated;
revoke execute on function public.current_bingo(uuid) from public, anon, authenticated;
revoke execute on function public.bingo_called(uuid) from public, anon, authenticated;
revoke execute on function public.wall_bingo(uuid) from public, anon, authenticated;
revoke execute on function public.bingo_control(uuid, text) from public, anon;
revoke execute on function public.bingo_call(uuid, integer) from public, anon;
revoke execute on function public.admin_bingo_state(uuid) from public, anon;
revoke execute on function public.hub_bingo(text, text) from public;
revoke execute on function public.claim_bingo(text, text, uuid) from public;
grant execute on function public.bingo_control(uuid, text) to authenticated;
grant execute on function public.bingo_call(uuid, integer) to authenticated;
grant execute on function public.admin_bingo_state(uuid) to authenticated;
grant execute on function public.hub_bingo(text, text) to anon, authenticated;
grant execute on function public.claim_bingo(text, text, uuid) to anon, authenticated;
