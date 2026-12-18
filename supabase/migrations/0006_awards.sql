-- Phase 2, part 4: awards voting. An award is a poll whose counts stay secret until the
-- host reveals the winner, which plays as an animation on the wall. Ties are shown as ties.
-- Additive only.

alter table public.polls
  add column kind text not null default 'poll' check (kind in ('poll', 'award')),
  add column revealed_at timestamptz;

-- Revealing closes voting and stamps the server's time, which the wall uses to play the
-- animation once.
create or replace function public.reveal_award(p_poll_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_poll public.polls%rowtype;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  select * into v_poll from public.polls where id = p_poll_id for update;
  if not found or v_poll.kind <> 'award' then
    raise exception 'award_not_found';
  end if;
  if v_poll.revealed_at is not null then
    return;
  end if;
  if v_poll.status = 'draft' then
    raise exception 'award_not_voted';
  end if;
  update public.polls set status = 'closed', revealed_at = now() where id = p_poll_id;
  update public.events set wall_mode = 'poll', wall_poll_id = p_poll_id where id = v_poll.event_id;
end;
$$;

-- Votes reopen only by starting over: clear the reveal when an award is opened again.
create or replace function public.clear_award_reveal()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'open' and old.status <> 'open' then
    new.revealed_at := null;
  end if;
  return new;
end;
$$;

create trigger polls_clear_award_reveal before update on public.polls
  for each row execute function public.clear_award_reveal();

-- Same as 0004, plus each poll's kind so phones can label awards.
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
        'kind', p.kind,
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

-- Same as 0005, plus award secrecy and winners.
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
      when e.wall_mode = 'quiz' and public.wall_quiz(e.wall_quiz_id) is not null then 'quiz'
      else 'welcome'
    end,
    'poll', case when e.wall_mode = 'poll' and p.id is not null then jsonb_build_object(
      'kind', p.kind,
      'question', p.question,
      'status', p.status,
      'revealed_at', p.revealed_at,
      'total', (select count(*) from public.poll_votes v where v.poll_id = p.id),
      -- An award's counts stay secret until the host reveals the winner.
      'options', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'label', o.label,
          'votes', case when p.kind = 'poll' or p.revealed_at is not null then
            (select count(*) from public.poll_votes v where v.option_id = o.id) end
        ) order by o.sort_order, o.id), '[]'::jsonb)
        from public.poll_options o
        where o.poll_id = p.id
      ),
      'winners', case when p.kind = 'award' and p.revealed_at is not null then (
        select coalesce(jsonb_agg(t.label order by t.sort_order, t.id), '[]'::jsonb)
        from (
          select o.label, o.sort_order, o.id,
            rank() over (order by (select count(*) from public.poll_votes v where v.option_id = o.id) desc) as place,
            (select count(*) from public.poll_votes v where v.option_id = o.id) as votes
          from public.poll_options o
          where o.poll_id = p.id
        ) t
        where t.place = 1 and t.votes > 0
      ) end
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
    ), '[]'::jsonb) end,
    'quiz', case when e.wall_mode = 'quiz' then public.wall_quiz(e.wall_quiz_id) end
  )
  from public.events e
  left join public.polls p on p.id = e.wall_poll_id and p.status <> 'draft'
  where e.slug = p_slug and e.status <> 'draft'
$$;

revoke execute on function public.reveal_award(uuid) from public, anon;
grant execute on function public.reveal_award(uuid) to authenticated;
revoke execute on function public.clear_award_reveal() from public, anon, authenticated;
