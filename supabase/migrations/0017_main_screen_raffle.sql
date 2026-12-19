-- One main screen: the raffle becomes a wall mode like the others. The host picks the prize
-- on screen and draws from the admin; the signed-in main screen plays each new draw. The
-- public wall only says the raffle is on and never carries a winner's name.

alter table public.events drop constraint events_wall_mode_check;
alter table public.events
  add constraint events_wall_mode_check
  check (wall_mode in ('welcome', 'poll', 'questions', 'quiz', 'bingo', 'teams', 'pick', 'timer', 'photos', 'raffle')),
  add column wall_prize_id uuid,
  add constraint events_wall_prize_fk foreign key (wall_prize_id, id)
    references public.prizes (id, event_id) on delete set null (wall_prize_id);

-- Screens and phones refetch when what's on the main screen changes, including which quiz,
-- team split or prize it shows.
create or replace function public.ping_wall_mode()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.wall_mode is distinct from old.wall_mode
     or new.wall_poll_id is distinct from old.wall_poll_id
     or new.wall_quiz_id is distinct from old.wall_quiz_id
     or new.wall_split_id is distinct from old.wall_split_id
     or new.wall_prize_id is distinct from old.wall_prize_id then
    perform public.ping_wall(new.id, 'wall_mode');
  end if;
  return null;
end;
$$;

-- A draw, a no-show or a claim: the main screen refetches the draws and plays new ones.
create or replace function public.ping_draw_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.ping_wall(coalesce(new.event_id, old.event_id), 'raffle');
  return null;
end;
$$;

create trigger draws_ping after insert or update or delete on public.draws
  for each row execute function public.ping_draw_change();

revoke execute on function public.ping_draw_change() from public, anon, authenticated;

-- As in 0015, with 'raffle' added. The raffle mode carries nothing but the mode itself.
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
      when e.wall_mode = 'raffle' then 'raffle'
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
