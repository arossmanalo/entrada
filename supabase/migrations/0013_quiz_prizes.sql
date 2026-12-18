-- Phase 2, part 11: a prize only the top players of a quiz can win ("top 5 of Party
-- trivia"). Ties at the cut-off are all in. Guests' groups are not touched. Additive only.

alter table public.prizes
  add column quiz_id uuid,
  add column quiz_top integer check (quiz_top is null or quiz_top between 1 and 100),
  add constraint prizes_quiz_fk foreign key (quiz_id, event_id)
    references public.quizzes (id, event_id) on delete set null (quiz_id),
  add constraint prizes_quiz_pair check (quiz_id is null or quiz_top is not null);

-- Same as 0001, plus the quiz restriction.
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
    and (
      v_prize.quiz_id is null
      or exists (
        select 1 from public.quiz_leaderboard(v_prize.quiz_id) l
        where l.guest_id = g.id and l.rank <= v_prize.quiz_top
      )
    )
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

-- For the raffle stage's "N people in the draw" counter: who is inside a quiz's top N.
create or replace function public.admin_quiz_top(p_quiz_id uuid, p_top integer)
returns uuid[]
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  return coalesce((select array_agg(l.guest_id) from public.quiz_leaderboard(p_quiz_id) l where l.rank <= p_top), '{}');
end;
$$;

revoke execute on function public.admin_quiz_top(uuid, integer) from public, anon;
grant execute on function public.admin_quiz_top(uuid, integer) to authenticated;
