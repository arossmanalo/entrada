-- Room for a few hundred guests at once.

-- What the crowd does (arriving, voting, answering, liking a question) matters to the main
-- screen and the host, never to other guests' phones. Sent to every phone, 200 answers to one
-- quiz question were 40,000 messages, more than Realtime allows; past its limit it drops
-- connections, the main screen's included. These go to a channel of their own that phones
-- don't join.
create or replace function public.ping_crowd(p_slug text, p_kind text, p_payload jsonb default '{}')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The event itself is being deleted, and everything in it with it.
  if p_slug is null then
    return;
  end if;
  perform realtime.send(p_payload, p_kind, 'wall:' || p_slug || ':crowd', false);
exception when others then
  -- A ping failure must never undo a vote or a check-in; screens also resync on a timer.
  raise warning 'crowd ping failed: %', sqlerrm;
end;
$$;

revoke execute on function public.ping_crowd(text, text, jsonb) from public, anon, authenticated;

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
  perform public.ping_crowd(
    v_slug, 'check_in', jsonb_build_object('first_name', v_first, 'count', v_count, 'at', new.checked_in_at));
  return new;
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
  elsif tg_table_name = 'poll_votes' then
    perform public.ping_crowd(
      (select e.slug from public.events e where e.id = coalesce(new.event_id, old.event_id)), 'poll_vote');
  else
    perform public.ping_wall(coalesce(new.event_id, old.event_id), 'poll');
  end if;
  return null;
end;
$$;

create or replace function public.ping_quiz_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'quiz_answers' then
    perform public.ping_crowd((select e.slug from public.events e where e.id = new.event_id), 'quiz_answer');
  else
    perform public.ping_wall(coalesce(new.event_id, old.event_id), 'quiz');
  end if;
  return null;
end;
$$;

create or replace function public.ping_question_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- A like, or a question only the host can see yet. Approving one still reaches the phones.
  if tg_table_name = 'question_votes' or tg_op = 'INSERT' then
    perform public.ping_crowd(
      (select e.slug from public.events e where e.id = coalesce(new.event_id, old.event_id)), 'qna_crowd');
  else
    perform public.ping_wall(coalesce(new.event_id, old.event_id), 'qna');
  end if;
  return null;
end;
$$;

-- As before, with the player ranking worked out once instead of twice.
create or replace function public.hub_quiz(p_slug text, p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_guest_id uuid;
  v_quiz public.quizzes%rowtype;
  v_question public.quiz_questions%rowtype;
  v_total integer;
  v_my_choice integer;
  v_my_elapsed integer;
  v_score integer;
  v_rank integer;
  v_players integer;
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
  select * into v_quiz from public.quizzes where id = public.current_quiz(v_event.id);
  if not found then
    return null;
  end if;

  select count(*) into v_total from public.quiz_questions where quiz_id = v_quiz.id;
  select count(*), max(l.score) filter (where l.guest_id = v_guest_id), max(l.rank) filter (where l.guest_id = v_guest_id)
  into v_players, v_score, v_rank
  from public.quiz_leaderboard(v_quiz.id) l;

  if v_quiz.status = 'finished' then
    return jsonb_build_object(
      'id', v_quiz.id, 'title', v_quiz.title, 'status', 'finished', 'total', v_total,
      'my_score', coalesce(v_score, 0), 'my_rank', v_rank, 'players', v_players
    );
  end if;

  select * into v_question from public.quiz_questions
  where quiz_id = v_quiz.id and position = v_quiz.current_index;
  select a.choice_index, a.elapsed_ms into v_my_choice, v_my_elapsed
  from public.quiz_answers a where a.question_id = v_question.id and a.guest_id = v_guest_id;

  return jsonb_build_object(
    'id', v_quiz.id,
    'title', v_quiz.title,
    'status', 'live',
    'total', v_total,
    'index', v_quiz.current_index,
    'phase', v_quiz.phase,
    'question_id', v_question.id,
    'prompt', v_question.prompt,
    'choices', to_jsonb(v_question.choices),
    'seconds', v_question.seconds,
    'seconds_left', case when v_quiz.phase = 'question' then greatest(0,
      v_question.seconds - extract(epoch from now() - v_quiz.question_started_at))::numeric(6, 1) end,
    'my_choice', v_my_choice,
    'correct_index', case when v_quiz.phase = 'reveal' then v_question.correct_index end,
    'my_points', case when v_quiz.phase = 'reveal' then case when v_my_choice is null then 0 else
      public.quiz_points(v_my_choice = v_question.correct_index, v_my_elapsed, v_question.seconds) end end,
    'my_score', coalesce(v_score, 0),
    'my_rank', v_rank,
    'players', v_players
  );
end;
$$;

-- As in 0021, with the guard against floods of made-up names raised from 120 to 600 a minute:
-- with the code on the big screen, a full room signs in within the same minute.
create or replace function public.self_check_in(
  p_slug text,
  p_full_name text,
  p_email text default null,
  p_code text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_host boolean := public.is_admin();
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
  if v_event.status <> 'open' then
    raise exception 'checkin_closed';
  end if;
  if not v_host then
    if not v_event.self_checkin_enabled then
      raise exception 'checkin_closed';
    end if;
    if p_code is distinct from v_event.checkin_code then
      raise exception 'checkin_code_invalid';
    end if;
  end if;

  perform public.lock_guest_list(v_event.id);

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
    if not v_host then
      select count(*) into v_recent
      from public.guests g
      where g.event_id = v_event.id and g.source = 'self' and g.created_at > now() - interval '1 minute';
      if v_recent >= 600 then
        raise exception 'rate_limited' using hint = 'Too many sign-ins at once. Try again in a minute.';
      end if;
    end if;

    insert into public.guests (event_id, full_name, email, source)
    values (v_event.id, v_name, v_email, case when v_host then 'walk_in' else 'self' end)
    returning id into v_guest_id;
    v_created := true;
  end if;

  insert into public.check_ins (event_id, guest_id, method)
  values (v_event.id, v_guest_id, case when v_host then 'staff' else 'self' end)
  on conflict (guest_id) do nothing;
  get diagnostics v_inserted = row_count;

  -- The token goes only to the guest's own phone, and only on the check-in that happened
  -- now, so typing someone else's name later never hands over their place.
  return (
    select jsonb_build_object(
      'first_name', public.first_name(g.full_name),
      'already_checked_in', v_inserted = 0,
      'registered_now', v_created,
      'ticket_token', case when v_inserted = 1 and not v_host then g.ticket_token end
    )
    from public.guests g
    where g.id = v_guest_id
  );
end;
$$;
