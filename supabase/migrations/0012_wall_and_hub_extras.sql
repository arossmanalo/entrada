-- Phase 2, part 10: puts bingo, teams, the picker, the timer and the photo wall on the
-- welcome wall, and gives the guest's page their table, team, photos, survey and
-- certificate in one call. Run after 0007-0011.

alter table public.events drop constraint events_wall_mode_check;
alter table public.events
  add constraint events_wall_mode_check
  check (wall_mode in ('welcome', 'poll', 'questions', 'quiz', 'bingo', 'teams', 'pick', 'timer', 'photos'));

create or replace function public.wall_extra(p_event_id uuid, p_mode text, p_split_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case p_mode
    when 'bingo' then public.wall_bingo(p_event_id)
    when 'teams' then public.wall_teams(p_split_id)
    when 'pick' then public.wall_pick(p_event_id)
    when 'timer' then public.wall_timer(p_event_id)
    when 'photos' then public.wall_photos(p_event_id)
  end
$$;

-- Same as 0006, plus the modes above under 'extra'.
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
      when e.wall_mode in ('bingo', 'teams', 'pick', 'timer', 'photos')
        and public.wall_extra(e.id, e.wall_mode, e.wall_split_id) is not null then e.wall_mode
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
    'quiz', case when e.wall_mode = 'quiz' then public.wall_quiz(e.wall_quiz_id) end,
    'extra', public.wall_extra(e.id, e.wall_mode, e.wall_split_id)
  )
  from public.events e
  left join public.polls p on p.id = e.wall_poll_id and p.status <> 'draft'
  where e.slug = p_slug and e.status <> 'draft'
$$;

-- The guest's own extras. Null unless the ticket is known and checked in.
create or replace function public.hub_extras(p_slug text, p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'table', public.guest_table(g.id),
    'team', case when e.status = 'open' then public.guest_team(g.id) end,
    'photos', jsonb_build_object(
      'status', case when e.status = 'open' then e.photos_status else 'off' end,
      'mine', public.guest_photos(g.id)
    ),
    'survey', public.guest_survey(e.id, g.id),
    'certificate', public.guest_certificate(e.id, g.id)
  )
  from public.events e
  join public.guests g on g.event_id = e.id
  join public.check_ins c on c.guest_id = g.id
  where e.slug = p_slug and e.status <> 'draft' and g.ticket_token = p_token
$$;

revoke execute on function public.wall_extra(uuid, text, uuid) from public, anon, authenticated;
revoke execute on function public.hub_extras(text, text) from public;
grant execute on function public.hub_extras(text, text) to anon, authenticated;
