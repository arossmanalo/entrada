-- Phase 2, part 3: host-paced trivia quiz. The host starts each question, guests answer on
-- their phones against a server clock, the host reveals the answer, and the wall shows the
-- answer spread and a final leaderboard. Additive only.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  status text not null default 'draft' check (status in ('draft', 'live', 'finished')),
  current_index integer check (current_index >= 0),
  phase text check (phase in ('question', 'reveal')),
  question_started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, event_id),
  check ((status = 'live') = (current_index is not null and phase is not null and question_started_at is not null))
);
-- One quiz runs at a time per event.
create unique index quizzes_one_live on public.quizzes (event_id) where status = 'live';

create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  position integer not null check (position >= 0),
  prompt text not null check (char_length(prompt) between 1 and 200),
  choices text[] not null check (array_length(choices, 1) between 2 and 4),
  correct_index integer not null check (correct_index >= 0 and correct_index < array_length(choices, 1)),
  seconds integer not null default 20 check (seconds between 5 and 120),
  unique (quiz_id, position),
  unique (id, quiz_id)
);

-- One answer per guest per question, never changed. elapsed_ms is measured by the server.
create table public.quiz_answers (
  question_id uuid not null,
  quiz_id uuid not null,
  guest_id uuid not null,
  event_id uuid not null,
  choice_index integer not null check (choice_index between 0 and 3),
  elapsed_ms integer not null check (elapsed_ms >= 0),
  answered_at timestamptz not null default now(),
  primary key (question_id, guest_id),
  foreign key (question_id, quiz_id) references public.quiz_questions (id, quiz_id) on delete cascade,
  foreign key (quiz_id, event_id) references public.quizzes (id, event_id) on delete cascade,
  foreign key (guest_id, event_id) references public.guests (id, event_id) on delete cascade
);
create index quiz_answers_quiz_idx on public.quiz_answers (quiz_id, guest_id);

alter table public.events drop constraint events_wall_mode_check;
alter table public.events
  add constraint events_wall_mode_check check (wall_mode in ('welcome', 'poll', 'questions', 'quiz')),
  add column wall_quiz_id uuid,
  add constraint events_wall_quiz_fk foreign key (wall_quiz_id, id)
    references public.quizzes (id, event_id) on delete set null (wall_quiz_id);

alter table public.quizzes enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_answers enable row level security;
create policy "admin full access" on public.quizzes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin full access" on public.quiz_questions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin full access" on public.quiz_answers
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.quizzes, public.quiz_questions, public.quiz_answers from anon;

-- ---------------------------------------------------------------------------
-- Pings. Phones listen to 'quiz' and 'poll' (something to show changed); only the wall
-- and the admin listen to the per-answer pings, so a room of phones doesn't refetch on
-- every answer.
-- ---------------------------------------------------------------------------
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
    perform public.ping_wall(coalesce(new.event_id, old.event_id), 'poll_vote');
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
    perform public.ping_wall(new.event_id, 'quiz_answer');
  else
    perform public.ping_wall(coalesce(new.event_id, old.event_id), 'quiz');
  end if;
  return null;
end;
$$;

create trigger quizzes_ping after insert or update or delete on public.quizzes
  for each row execute function public.ping_quiz_change();
create trigger quiz_answers_ping after insert on public.quiz_answers
  for each row execute function public.ping_quiz_change();

create or replace function public.ping_wall_quiz()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.wall_quiz_id is distinct from old.wall_quiz_id then
    perform public.ping_wall(new.id, 'wall_mode');
  end if;
  return null;
end;
$$;

create trigger events_wall_quiz_ping after update on public.events
  for each row execute function public.ping_wall_quiz();

-- ---------------------------------------------------------------------------
-- Scoring (derived, never stored)
-- ---------------------------------------------------------------------------

-- 500 for a right answer plus up to 500 more for speed; nothing for a wrong one.
create or replace function public.quiz_points(p_correct boolean, p_elapsed_ms integer, p_seconds integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when p_correct then 500 + round(500 * greatest(0, 1 - p_elapsed_ms::numeric / (p_seconds * 1000)))::integer
    else 0
  end
$$;

-- "Maria S." for the projector: never a full name, and two Marias can still be told apart.
create or replace function public.display_name(p_full_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when position(' ' in trim(p_full_name)) = 0 then trim(p_full_name)
    else public.first_name(p_full_name) || ' '
      || upper(left(regexp_replace(trim(p_full_name), '^.*\s', ''), 1)) || '.'
  end
$$;

-- Scores so far. The question still open for answers is left out, so a score can't
-- give away whether an answer was right before the reveal. Ties share a rank.
create or replace function public.quiz_leaderboard(p_quiz_id uuid)
returns table (guest_id uuid, score integer, correct integer, rank integer)
language sql
stable
security definer
set search_path = ''
as $$
  select s.guest_id, s.score, s.correct, (rank() over (order by s.score desc))::integer
  from (
    select a.guest_id,
      sum(public.quiz_points(a.choice_index = q.correct_index, a.elapsed_ms, q.seconds))::integer as score,
      (count(*) filter (where a.choice_index = q.correct_index))::integer as correct
    from public.quiz_answers a
    join public.quiz_questions q on q.id = a.question_id
    join public.quizzes z on z.id = a.quiz_id
    where a.quiz_id = p_quiz_id
      and not (z.status = 'live' and z.phase = 'question' and q.position = z.current_index)
    group by a.guest_id
  ) s
$$;

-- ---------------------------------------------------------------------------
-- Admin functions
-- ---------------------------------------------------------------------------

-- Create or rewrite a draft quiz and all its questions in one transaction.
-- p_questions: [{ "prompt": text, "choices": [text, ...], "correct": int, "seconds": int }, ...]
create or replace function public.save_quiz(p_event_id uuid, p_quiz_id uuid, p_title text, p_questions jsonb)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_quiz_id uuid := p_quiz_id;
  v_title text := trim(coalesce(p_title, ''));
  v_question jsonb;
  v_position integer := 0;
  v_choices text[];
  v_prompt text;
  v_correct integer;
  v_seconds integer;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  if char_length(v_title) not between 1 and 120
     or jsonb_typeof(p_questions) <> 'array'
     or jsonb_array_length(p_questions) not between 1 and 50 then
    raise exception 'quiz_invalid';
  end if;

  if v_quiz_id is null then
    insert into public.quizzes (event_id, title) values (p_event_id, v_title) returning id into v_quiz_id;
  else
    update public.quizzes set title = v_title
    where id = v_quiz_id and event_id = p_event_id and status = 'draft';
    if not found then
      raise exception 'quiz_not_draft';
    end if;
    delete from public.quiz_questions where quiz_id = v_quiz_id;
  end if;

  for v_question in select value from jsonb_array_elements(p_questions) loop
    v_prompt := trim(coalesce(v_question ->> 'prompt', ''));
    if jsonb_typeof(v_question -> 'choices') <> 'array' then
      raise exception 'quiz_invalid';
    end if;
    select array_agg(trim(c) order by n) into v_choices
    from jsonb_array_elements_text(v_question -> 'choices') with ordinality as t(c, n);
    v_correct := (v_question ->> 'correct')::integer;
    v_seconds := coalesce((v_question ->> 'seconds')::integer, 20);
    if char_length(v_prompt) not between 1 and 200
       or coalesce(array_length(v_choices, 1), 0) not between 2 and 4
       or exists (select 1 from unnest(v_choices) c where char_length(c) not between 1 and 100)
       or v_correct is null or v_correct < 0 or v_correct >= array_length(v_choices, 1)
       or v_seconds not between 5 and 120 then
      raise exception 'quiz_invalid';
    end if;
    insert into public.quiz_questions (quiz_id, position, prompt, choices, correct_index, seconds)
    values (v_quiz_id, v_position, v_prompt, v_choices, v_correct, v_seconds);
    v_position := v_position + 1;
  end loop;

  return v_quiz_id;
end;
$$;

-- Move a quiz along. p_expected_index is the question the host is looking at, so a double
-- click or a second admin tab can't skip a question: a repeated step is a no-op.
create or replace function public.quiz_control(p_quiz_id uuid, p_action text, p_expected_index integer default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_quiz public.quizzes%rowtype;
  v_count integer;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  select * into v_quiz from public.quizzes where id = p_quiz_id for update;
  if not found then
    raise exception 'quiz_not_found';
  end if;
  select count(*) into v_count from public.quiz_questions where quiz_id = p_quiz_id;

  if p_action = 'start' then
    if v_quiz.status = 'live' then
      return;
    end if;
    if v_quiz.status <> 'draft' or v_count = 0 then
      raise exception 'quiz_step_changed';
    end if;
    begin
      update public.quizzes
      set status = 'live', current_index = 0, phase = 'question', question_started_at = now()
      where id = p_quiz_id;
    exception when unique_violation then
      raise exception 'quiz_already_live';
    end;

  elsif p_action = 'reveal' then
    if v_quiz.status = 'live' and v_quiz.current_index = p_expected_index and v_quiz.phase = 'reveal' then
      return;
    end if;
    if v_quiz.status <> 'live' or v_quiz.current_index is distinct from p_expected_index then
      raise exception 'quiz_step_changed';
    end if;
    update public.quizzes set phase = 'reveal' where id = p_quiz_id;

  elsif p_action = 'next' then
    if v_quiz.status = 'live' and v_quiz.current_index = p_expected_index + 1 and v_quiz.phase = 'question' then
      return;
    end if;
    if v_quiz.status <> 'live' or v_quiz.current_index is distinct from p_expected_index or v_quiz.phase <> 'reveal' then
      raise exception 'quiz_step_changed';
    end if;
    if v_quiz.current_index + 1 >= v_count then
      raise exception 'quiz_no_more_questions';
    end if;
    update public.quizzes
    set current_index = current_index + 1, phase = 'question', question_started_at = now()
    where id = p_quiz_id;

  elsif p_action = 'finish' then
    if v_quiz.status = 'finished' then
      return;
    end if;
    if v_quiz.status <> 'live' then
      raise exception 'quiz_step_changed';
    end if;
    update public.quizzes
    set status = 'finished', current_index = null, phase = null, question_started_at = null, finished_at = now()
    where id = p_quiz_id;

  elsif p_action = 'reset' then
    delete from public.quiz_answers where quiz_id = p_quiz_id;
    update public.quizzes
    set status = 'draft', current_index = null, phase = null, question_started_at = null, finished_at = null
    where id = p_quiz_id;

  else
    raise exception 'quiz_step_changed';
  end if;
end;
$$;

-- Admin only: the host's screen. Seconds left come from the server clock, answers counts
-- the open question, and results use full names.
create or replace function public.admin_quiz_state(p_quiz_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_quiz public.quizzes%rowtype;
  v_question public.quiz_questions%rowtype;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  select * into v_quiz from public.quizzes where id = p_quiz_id;
  if not found then
    raise exception 'quiz_not_found';
  end if;
  select * into v_question from public.quiz_questions
  where quiz_id = v_quiz.id and position = v_quiz.current_index;
  return jsonb_build_object(
    'seconds_left', case when v_quiz.phase = 'question' then greatest(0,
      v_question.seconds - extract(epoch from now() - v_quiz.question_started_at))::numeric(6, 1) end,
    'answers', (select count(*) from public.quiz_answers a where a.question_id = v_question.id),
    'players', (select count(*) from public.check_ins c where c.event_id = v_quiz.event_id),
    'results', coalesce((
      select jsonb_agg(jsonb_build_object('name', g.full_name, 'score', l.score, 'correct', l.correct, 'rank', l.rank)
        order by l.rank, g.full_name)
      from public.quiz_leaderboard(p_quiz_id) l
      join public.guests g on g.id = l.guest_id
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- What phones and the wall see. Seconds left are computed here, so no device ever
-- compares its own clock with the server's.
-- ---------------------------------------------------------------------------

-- The event's quiz to show: the live one, else one that finished in the last hour.
create or replace function public.current_quiz(p_event_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select z.id
  from public.quizzes z
  where z.event_id = p_event_id
    and (z.status = 'live' or (z.status = 'finished' and z.finished_at > now() - interval '1 hour'))
  order by (z.status = 'live') desc, z.finished_at desc nulls last
  limit 1
$$;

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
  select l.score, l.rank into v_score, v_rank from public.quiz_leaderboard(v_quiz.id) l where l.guest_id = v_guest_id;
  select count(*) into v_players from public.quiz_leaderboard(v_quiz.id);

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

-- Answer the open question once. Late answers are refused by the server's clock, with one
-- second of grace for the network.
create or replace function public.answer_quiz(p_slug text, p_token text, p_question_id uuid, p_choice integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_guest_id uuid;
  v_quiz public.quizzes%rowtype;
  v_question public.quiz_questions%rowtype;
  v_elapsed_ms integer;
  v_inserted integer;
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

  select q.* into v_question
  from public.quiz_questions q
  join public.quizzes z on z.id = q.quiz_id
  where q.id = p_question_id and z.event_id = v_event.id;
  if not found then
    raise exception 'quiz_question_closed';
  end if;
  select * into v_quiz from public.quizzes where id = v_question.quiz_id;
  if v_event.status <> 'open' or v_quiz.status <> 'live' or v_quiz.phase <> 'question'
     or v_quiz.current_index <> v_question.position then
    raise exception 'quiz_question_closed';
  end if;
  v_elapsed_ms := (extract(epoch from now() - v_quiz.question_started_at) * 1000)::integer;
  if v_elapsed_ms > v_question.seconds * 1000 + 1000 then
    raise exception 'quiz_time_up';
  end if;
  if p_choice is null or p_choice < 0 or p_choice >= array_length(v_question.choices, 1) then
    raise exception 'quiz_choice_invalid';
  end if;

  insert into public.quiz_answers (question_id, quiz_id, guest_id, event_id, choice_index, elapsed_ms)
  values (v_question.id, v_quiz.id, v_guest_id, v_event.id, p_choice, least(v_elapsed_ms, v_question.seconds * 1000))
  on conflict (question_id, guest_id) do nothing;
  get diagnostics v_inserted = row_count;
  return jsonb_build_object('already_answered', v_inserted = 0);
end;
$$;

-- Quiz section of the wall: question and answer count, then the answer spread and the
-- right answer at the reveal, then the top ten when it finishes.
create or replace function public.wall_quiz(p_quiz_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_quiz public.quizzes%rowtype;
  v_question public.quiz_questions%rowtype;
  v_total integer;
begin
  select * into v_quiz from public.quizzes where id = p_quiz_id and status <> 'draft';
  if not found then
    return null;
  end if;
  select count(*) into v_total from public.quiz_questions where quiz_id = v_quiz.id;

  if v_quiz.status = 'finished' then
    return jsonb_build_object(
      'title', v_quiz.title, 'status', 'finished', 'total', v_total,
      'leaderboard', coalesce((
        select jsonb_agg(jsonb_build_object('name', public.display_name(g.full_name), 'score', l.score, 'rank', l.rank)
          order by l.rank, public.display_name(g.full_name))
        from (select * from public.quiz_leaderboard(v_quiz.id) order by rank limit 10) l
        join public.guests g on g.id = l.guest_id
      ), '[]'::jsonb)
    );
  end if;

  select * into v_question from public.quiz_questions
  where quiz_id = v_quiz.id and position = v_quiz.current_index;
  return jsonb_build_object(
    'title', v_quiz.title,
    'status', 'live',
    'total', v_total,
    'index', v_quiz.current_index,
    'phase', v_quiz.phase,
    'prompt', v_question.prompt,
    'choices', to_jsonb(v_question.choices),
    'seconds', v_question.seconds,
    'seconds_left', case when v_quiz.phase = 'question' then greatest(0,
      v_question.seconds - extract(epoch from now() - v_quiz.question_started_at))::numeric(6, 1) end,
    'answers', (select count(*) from public.quiz_answers a where a.question_id = v_question.id),
    'counts', case when v_quiz.phase = 'reveal' then (
      select jsonb_agg((select count(*) from public.quiz_answers a
                        where a.question_id = v_question.id and a.choice_index = i - 1) order by i)
      from generate_series(1, array_length(v_question.choices, 1)) i
    ) end,
    'correct_index', case when v_quiz.phase = 'reveal' then v_question.correct_index end
  );
end;
$$;

-- Same as 0004, plus the quiz mode.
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
    ), '[]'::jsonb) end,
    'quiz', case when e.wall_mode = 'quiz' then public.wall_quiz(e.wall_quiz_id) end
  )
  from public.events e
  left join public.polls p on p.id = e.wall_poll_id and p.status <> 'draft'
  where e.slug = p_slug and e.status <> 'draft'
$$;

revoke execute on function public.ping_quiz_change() from public, anon, authenticated;
revoke execute on function public.ping_wall_quiz() from public, anon, authenticated;
revoke execute on function public.quiz_points(boolean, integer, integer) from public, anon;
revoke execute on function public.display_name(text) from public, anon;
revoke execute on function public.quiz_leaderboard(uuid) from public, anon;
revoke execute on function public.current_quiz(uuid) from public, anon, authenticated;
revoke execute on function public.wall_quiz(uuid) from public, anon, authenticated;
revoke execute on function public.save_quiz(uuid, uuid, text, jsonb) from public, anon;
revoke execute on function public.quiz_control(uuid, text, integer) from public, anon;
revoke execute on function public.hub_quiz(text, text) from public;
revoke execute on function public.answer_quiz(text, text, uuid, integer) from public;
revoke execute on function public.quiz_points(boolean, integer, integer) from authenticated;
revoke execute on function public.display_name(text) from authenticated;
revoke execute on function public.quiz_leaderboard(uuid) from authenticated;
revoke execute on function public.admin_quiz_state(uuid) from public, anon;
grant execute on function public.admin_quiz_state(uuid) to authenticated;
grant execute on function public.save_quiz(uuid, uuid, text, jsonb) to authenticated;
grant execute on function public.quiz_control(uuid, text, integer) to authenticated;
grant execute on function public.hub_quiz(text, text) to anon, authenticated;
grant execute on function public.answer_quiz(text, text, uuid, integer) to anon, authenticated;
