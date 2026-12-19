-- Closes two gaps with the plan:
-- 1. The host chooses the animation that reveals an award's winner (or 'shuffle').
-- 2. Closing an event opens its feedback survey, if it has questions and the host
--    hasn't set the survey yet. The host can still open or close it by hand.

alter table public.polls
  add column reveal_animation text not null default 'shuffle' check (char_length(reveal_animation) <= 40);

drop function public.reveal_award(uuid);

create or replace function public.reveal_award(p_poll_id uuid, p_animation text)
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
  if p_animation is null or char_length(p_animation) > 40 then
    raise exception 'animation_invalid';
  end if;
  if v_poll.revealed_at is not null then
    return;
  end if;
  if v_poll.status = 'draft' then
    raise exception 'award_not_voted';
  end if;
  update public.polls set status = 'closed', revealed_at = now(), reveal_animation = p_animation where id = p_poll_id;
  update public.events set wall_mode = 'poll', wall_poll_id = p_poll_id where id = v_poll.event_id;
end;
$$;

-- Same as 0012, plus the award's chosen animation.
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
      'reveal_animation', p.reveal_animation,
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

create or replace function public.open_survey_on_close()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'closed' and old.status <> 'closed' and new.survey_status = 'off'
     and exists (select 1 from public.survey_questions q where q.event_id = new.id) then
    new.survey_status := 'open';
  end if;
  return new;
end;
$$;

create trigger events_open_survey_on_close before update on public.events
  for each row execute function public.open_survey_on_close();

revoke execute on function public.reveal_award(uuid, text) from public, anon;
grant execute on function public.reveal_award(uuid, text) to authenticated;
revoke execute on function public.open_survey_on_close() from public, anon, authenticated;
