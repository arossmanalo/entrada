-- Phase 2, part 2: guest Q&A. Guests ask from the hub, the admin approves before anyone
-- else sees a question, guests upvote approved ones, and the wall can show the top ones.
-- Additive only: the app keeps working on a database that has not run this yet.

alter table public.events
  add column qna_status text not null default 'off' check (qna_status in ('off', 'open', 'closed'));

alter table public.events drop constraint events_wall_mode_check;
alter table public.events
  add constraint events_wall_mode_check check (wall_mode in ('welcome', 'poll', 'questions'));

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  guest_id uuid not null,
  body text not null check (char_length(body) between 3 and 280),
  status text not null default 'pending' check (status in ('pending', 'approved', 'answered', 'hidden')),
  created_at timestamptz not null default now(),
  unique (id, event_id),
  foreign key (guest_id, event_id) references public.guests (id, event_id) on delete cascade
);
create index questions_event_idx on public.questions (event_id, status, created_at);
create index questions_guest_idx on public.questions (guest_id, created_at);

create table public.question_votes (
  question_id uuid not null,
  guest_id uuid not null,
  event_id uuid not null,
  voted_at timestamptz not null default now(),
  primary key (question_id, guest_id),
  foreign key (question_id, event_id) references public.questions (id, event_id) on delete cascade,
  foreign key (guest_id, event_id) references public.guests (id, event_id) on delete cascade
);

alter table public.questions enable row level security;
alter table public.question_votes enable row level security;
create policy "admin full access" on public.questions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin full access" on public.question_votes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.questions, public.question_votes from anon;

create or replace function public.ping_question_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.ping_wall(coalesce(new.event_id, old.event_id), 'qna');
  return null;
end;
$$;

create trigger questions_ping after insert or update or delete on public.questions
  for each row execute function public.ping_question_change();
create trigger question_votes_ping after insert or delete on public.question_votes
  for each row execute function public.ping_question_change();

create or replace function public.ping_qna_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.qna_status is distinct from old.qna_status then
    perform public.ping_wall(new.id, 'qna');
  end if;
  return null;
end;
$$;

create trigger events_qna_status_ping after update on public.events
  for each row execute function public.ping_qna_status();

-- ---------------------------------------------------------------------------
-- Attendee functions
-- ---------------------------------------------------------------------------

-- Same as 0003, plus the Q&A section. Approved and answered questions are shown to every
-- checked-in guest without names; pending ones only to the guest who asked.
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
    ), '[]'::jsonb) end,
    'qna', jsonb_build_object(
      'status', case when c.id is null or e.status <> 'open' then 'off' else e.qna_status end,
      'questions', case when c.id is null or e.status <> 'open' or e.qna_status = 'off' then '[]'::jsonb else coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', q.id,
          'body', q.body,
          'status', q.status,
          'mine', q.guest_id = g.id,
          'votes', (select count(*) from public.question_votes qv where qv.question_id = q.id),
          'i_voted', exists (
            select 1 from public.question_votes qv where qv.question_id = q.id and qv.guest_id = g.id
          )
        ) order by (q.status = 'answered'), q.created_at desc)
        from public.questions q
        where q.event_id = e.id
          and (q.status in ('approved', 'answered') or (q.status = 'pending' and q.guest_id = g.id))
      ), '[]'::jsonb) end
    )
  )
  from public.guests g
  join public.events e on e.id = g.event_id
  left join public.check_ins c on c.guest_id = g.id
  where e.slug = p_slug and e.status <> 'draft' and g.ticket_token = p_token
$$;

-- Shared checks for the Q&A functions: the guest holding this ticket, checked in, with Q&A open.
create or replace function public.qna_guest(p_slug text, p_token text)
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
  if v_event.status <> 'open' or v_event.qna_status <> 'open' then
    raise exception 'qna_closed';
  end if;
  return query select v_event.id, v_guest_id;
end;
$$;

create or replace function public.ask_question(p_slug text, p_token text, p_body text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_guest_id uuid;
  v_body text := trim(regexp_replace(coalesce(p_body, ''), '\s+', ' ', 'g'));
  v_id uuid;
begin
  select q.event_id, q.guest_id into v_event_id, v_guest_id from public.qna_guest(p_slug, p_token) q;

  if char_length(v_body) < 3 or char_length(v_body) > 280 then
    raise exception 'question_invalid';
  end if;
  -- Serialise one guest's questions so the limits below can't be raced.
  perform 1 from public.guests g where g.id = v_guest_id for update;
  if exists (
    select 1 from public.questions q
    where q.guest_id = v_guest_id and q.created_at > now() - interval '20 seconds'
  ) then
    raise exception 'question_too_soon';
  end if;
  if (select count(*) from public.questions q where q.guest_id = v_guest_id) >= 10 then
    raise exception 'question_limit';
  end if;

  insert into public.questions (event_id, guest_id, body)
  values (v_event_id, v_guest_id, v_body)
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end;
$$;

-- Upvote (or take back an upvote on) an approved question. Repeating either is a no-op.
create or replace function public.vote_question(p_slug text, p_token text, p_question_id uuid, p_on boolean)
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
  select q.event_id, q.guest_id into v_event_id, v_guest_id from public.qna_guest(p_slug, p_token) q;

  if not exists (
    select 1 from public.questions q
    where q.id = p_question_id and q.event_id = v_event_id and q.status = 'approved'
  ) then
    raise exception 'question_unavailable';
  end if;

  if p_on then
    insert into public.question_votes (question_id, guest_id, event_id)
    values (p_question_id, v_guest_id, v_event_id)
    on conflict do nothing;
  else
    delete from public.question_votes qv where qv.question_id = p_question_id and qv.guest_id = v_guest_id;
  end if;
end;
$$;

-- Same as 0003, plus the questions mode: the top approved questions, no names.
create or replace function public.public_wall(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'mode', case
      when e.wall_mode = 'poll' and p.id is not null then 'poll'
      when e.wall_mode = 'questions' then 'questions'
      else 'welcome'
    end,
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
    ) end,
    'questions', case when e.wall_mode = 'questions' then coalesce((
      select jsonb_agg(jsonb_build_object('body', t.body, 'votes', t.votes) order by t.votes desc, t.created_at)
      from (
        select q.body, q.created_at,
          (select count(*) from public.question_votes qv where qv.question_id = q.id) as votes
        from public.questions q
        where q.event_id = e.id and q.status = 'approved'
        order by votes desc, q.created_at
        limit 8
      ) t
    ), '[]'::jsonb) end
  )
  from public.events e
  left join public.polls p on p.id = e.wall_poll_id and p.status <> 'draft'
  where e.slug = p_slug and e.status <> 'draft'
$$;

revoke execute on function public.ping_question_change() from public, anon, authenticated;
revoke execute on function public.ping_qna_status() from public, anon, authenticated;
revoke execute on function public.qna_guest(text, text) from public, anon, authenticated;
revoke execute on function public.ask_question(text, text, text) from public;
revoke execute on function public.vote_question(text, text, uuid, boolean) from public;
grant execute on function public.ask_question(text, text, text) to anon, authenticated;
grant execute on function public.vote_question(text, text, uuid, boolean) to anon, authenticated;
