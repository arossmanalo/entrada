-- Phase 2, part 1: the attendee hub (/e/<slug>/me) and live polls.
-- Additive only: the app keeps working on a database that has not run this yet.

-- ---------------------------------------------------------------------------
-- Hub identity: the phone that first checks a guest in gets their ticket.
-- Before, only guests created by the check-in got it, so pre-registered guests
-- who typed their name could not use the hub. Handing it out on the first
-- check-in only means a later device typing the same name never receives it.
-- ---------------------------------------------------------------------------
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
    returning id into v_guest_id;
    v_created := true;
  end if;

  insert into public.check_ins (event_id, guest_id, method)
  values (v_event.id, v_guest_id, 'self')
  on conflict (guest_id) do nothing;
  get diagnostics v_inserted = row_count;

  return (
    select jsonb_build_object(
      'first_name', public.first_name(g.full_name),
      'already_checked_in', v_inserted = 0,
      'registered_now', v_created,
      'ticket_token', case when v_inserted = 1 then g.ticket_token end
    )
    from public.guests g
    where g.id = v_guest_id
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Polls
-- ---------------------------------------------------------------------------
create table public.polls (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  question text not null check (char_length(question) between 1 and 200),
  status text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, event_id)
);
create index polls_event_idx on public.polls (event_id, sort_order);

create table public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 100),
  sort_order integer not null default 0,
  unique (id, poll_id)
);
create index poll_options_poll_idx on public.poll_options (poll_id, sort_order);

-- One vote per guest per poll; changing your answer updates the row.
create table public.poll_votes (
  poll_id uuid not null,
  option_id uuid not null,
  guest_id uuid not null,
  event_id uuid not null,
  voted_at timestamptz not null default now(),
  primary key (poll_id, guest_id),
  foreign key (poll_id, event_id) references public.polls (id, event_id) on delete cascade,
  foreign key (option_id, poll_id) references public.poll_options (id, poll_id) on delete cascade,
  foreign key (guest_id, event_id) references public.guests (id, event_id) on delete cascade
);
create index poll_votes_option_idx on public.poll_votes (option_id);

-- What the projected wall shows: arrivals, or the results of one poll of this event.
alter table public.events
  add column wall_mode text not null default 'welcome' check (wall_mode in ('welcome', 'poll')),
  add column wall_poll_id uuid,
  add constraint events_wall_poll_fk foreign key (wall_poll_id, id)
    references public.polls (id, event_id) on delete set null (wall_poll_id);

alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;
create policy "admin full access" on public.polls
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin full access" on public.poll_options
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin full access" on public.poll_votes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.polls, public.poll_options, public.poll_votes from anon;

-- ---------------------------------------------------------------------------
-- "Something changed" pings on the event's wall channel. The channel is public, so
-- clients treat a ping only as a prompt to refetch; the payload carries nothing.
-- ---------------------------------------------------------------------------
create or replace function public.ping_wall(p_event_id uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text;
begin
  select e.slug into v_slug from public.events e where e.id = p_event_id;
  if v_slug is null then
    return;
  end if;
  begin
    perform realtime.send('{}'::jsonb, p_kind, 'wall:' || v_slug, false);
  exception when others then
    -- A ping failure must never undo a vote or an edit; screens also resync on a timer.
    raise warning 'wall ping failed: %', sqlerrm;
  end;
end;
$$;

create or replace function public.ping_poll_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'poll_options' then
    perform public.ping_wall(
      (select p.event_id from public.polls p where p.id = coalesce(new.poll_id, old.poll_id)),
      'poll'
    );
  else
    perform public.ping_wall(coalesce(new.event_id, old.event_id), 'poll');
  end if;
  return null;
end;
$$;

create trigger polls_ping after insert or update or delete on public.polls
  for each row execute function public.ping_poll_change();
create trigger poll_options_ping after insert or update or delete on public.poll_options
  for each row execute function public.ping_poll_change();
create trigger poll_votes_ping after insert or update or delete on public.poll_votes
  for each row execute function public.ping_poll_change();

create or replace function public.ping_wall_mode()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.wall_mode is distinct from old.wall_mode or new.wall_poll_id is distinct from old.wall_poll_id then
    perform public.ping_wall(new.id, 'wall_mode');
  end if;
  return null;
end;
$$;

create trigger events_wall_mode_ping after update on public.events
  for each row execute function public.ping_wall_mode();

-- ---------------------------------------------------------------------------
-- Attendee functions (the ticket token is the secret)
-- ---------------------------------------------------------------------------

-- Everything the hub shows for this guest. Null when the link or ticket is wrong.
create or replace function public.hub_state(p_slug text, p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'first_name', public.first_name(g.full_name),
    'event_status', e.status,
    'checked_in', c.id is not null,
    'polls', case when c.id is null or e.status <> 'open' then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'question', p.question,
        'my_option_id', v.option_id,
        'options', (
          select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label)
            order by o.sort_order, o.id), '[]'::jsonb)
          from public.poll_options o
          where o.poll_id = p.id
        )
      ) order by p.sort_order, p.created_at)
      from public.polls p
      left join public.poll_votes v on v.poll_id = p.id and v.guest_id = g.id
      where p.event_id = e.id and p.status = 'open'
    ), '[]'::jsonb) end
  )
  from public.guests g
  join public.events e on e.id = g.event_id
  left join public.check_ins c on c.guest_id = g.id
  where e.slug = p_slug and e.status <> 'draft' and g.ticket_token = p_token
$$;

-- Vote, or change your vote, while the poll is open. Only checked-in guests vote.
create or replace function public.cast_vote(p_slug text, p_token text, p_option_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_guest_id uuid;
  v_poll_id uuid;
begin
  select * into v_event from public.events where slug = p_slug;
  if not found or v_event.status = 'draft' then
    raise exception 'event_not_found';
  end if;

  select g.id into v_guest_id
  from public.guests g
  where g.event_id = v_event.id and g.ticket_token = p_token;
  if v_guest_id is null then
    raise exception 'ticket_unknown';
  end if;
  if not exists (select 1 from public.check_ins c where c.guest_id = v_guest_id) then
    raise exception 'not_checked_in';
  end if;

  select o.poll_id into v_poll_id
  from public.poll_options o
  join public.polls p on p.id = o.poll_id
  where o.id = p_option_id and p.event_id = v_event.id;
  if v_poll_id is null then
    raise exception 'option_invalid';
  end if;
  if v_event.status <> 'open' or (select p.status from public.polls p where p.id = v_poll_id) <> 'open' then
    raise exception 'poll_closed';
  end if;

  insert into public.poll_votes (poll_id, option_id, guest_id, event_id)
  values (v_poll_id, p_option_id, v_guest_id, v_event.id)
  on conflict (poll_id, guest_id) do update
    set option_id = excluded.option_id, voted_at = now()
    where public.poll_votes.option_id is distinct from excluded.option_id;

  return jsonb_build_object('poll_id', v_poll_id, 'option_id', p_option_id);
end;
$$;

-- What the projected wall shows. Vote counts only, never who voted.
create or replace function public.public_wall(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'mode', case when e.wall_mode = 'poll' and p.id is not null then 'poll' else 'welcome' end,
    'poll', case when e.wall_mode = 'poll' and p.id is not null then jsonb_build_object(
      'question', p.question,
      'status', p.status,
      'total', (select count(*) from public.poll_votes v where v.poll_id = p.id),
      'options', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'label', o.label,
          'votes', (select count(*) from public.poll_votes v where v.option_id = o.id)
        ) order by o.sort_order, o.id), '[]'::jsonb)
        from public.poll_options o
        where o.poll_id = p.id
      )
    ) end
  )
  from public.events e
  left join public.polls p on p.id = e.wall_poll_id and p.status <> 'draft'
  where e.slug = p_slug and e.status <> 'draft'
$$;

revoke execute on function public.ping_wall(uuid, text) from public, anon, authenticated;
revoke execute on function public.ping_poll_change() from public, anon, authenticated;
revoke execute on function public.ping_wall_mode() from public, anon, authenticated;
revoke execute on function public.hub_state(text, text) from public;
revoke execute on function public.cast_vote(text, text, uuid) from public;
revoke execute on function public.public_wall(text) from public;
grant execute on function public.hub_state(text, text) to anon, authenticated;
grant execute on function public.cast_vote(text, text, uuid) to anon, authenticated;
grant execute on function public.public_wall(text) to anon, authenticated;
