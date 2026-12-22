-- Trivia: a buzzer round. The host opens a question, a button appears on every checked-in
-- guest's phone and the first to press it has the floor. That guest answers either on their
-- phone or out loud, for the host to mark. A wrong answer closes the button without giving
-- the answer away, so the host can open it again to everyone who hasn't tried. Additive only.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.trivias (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  -- 'phone': the guest picks one of the choices. 'host': they say it and the host marks it.
  answer_mode text not null check (answer_mode in ('phone', 'host')),
  status text not null default 'draft' check (status in ('draft', 'live', 'finished')),
  current_index integer check (current_index >= 0),
  -- ready: the title is up and nothing is asked yet. open: the button works. closed: someone
  -- has the floor or has missed. reveal: the answer is out.
  phase text check (phase in ('ready', 'open', 'closed', 'reveal')),
  -- Goes up with every change, so a tap made on an outdated screen can be refused.
  step integer not null default 0,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, event_id),
  check ((status = 'live') = (current_index is not null and phase is not null))
);
-- One trivia runs at a time per event.
create unique index trivias_one_live on public.trivias (event_id) where status = 'live';

create table public.trivia_questions (
  id uuid primary key default gen_random_uuid(),
  trivia_id uuid not null references public.trivias (id) on delete cascade,
  position integer not null check (position >= 0),
  prompt text not null check (char_length(prompt) between 1 and 200),
  choices text[] check (array_length(choices, 1) between 2 and 4),
  correct_index integer check (correct_index >= 0 and correct_index < array_length(choices, 1)),
  answer text check (char_length(answer) between 1 and 100),
  unique (trivia_id, position),
  unique (id, trivia_id),
  -- Either choices with one marked correct, or the answer the host listens for.
  check ((choices is null) = (correct_index is null) and (choices is null) = (answer is not null))
);

-- One go per guest per question. `correct` stays empty while the guest is still answering.
create table public.trivia_attempts (
  question_id uuid not null,
  trivia_id uuid not null,
  guest_id uuid not null,
  event_id uuid not null,
  choice_index integer check (choice_index between 0 and 3),
  correct boolean,
  -- The clock, not the transaction's start, so attempts always sort in the order they won.
  pressed_at timestamptz not null default clock_timestamp(),
  primary key (question_id, guest_id),
  foreign key (question_id, trivia_id) references public.trivia_questions (id, trivia_id) on delete cascade,
  foreign key (trivia_id, event_id) references public.trivias (id, event_id) on delete cascade,
  foreign key (guest_id, event_id) references public.guests (id, event_id) on delete cascade
);
-- However many press together, a question has one guest answering it or one who got it right.
create unique index trivia_attempts_one_floor on public.trivia_attempts (question_id)
  where correct is distinct from false;
create index trivia_attempts_trivia_idx on public.trivia_attempts (trivia_id, guest_id);

alter table public.events drop constraint events_wall_mode_check;
alter table public.events
  add constraint events_wall_mode_check
  check (wall_mode in (
    'welcome', 'poll', 'questions', 'quiz', 'trivia', 'bingo', 'teams', 'pick', 'timer', 'photos', 'raffle'
  )),
  add column wall_trivia_id uuid,
  add constraint events_wall_trivia_fk foreign key (wall_trivia_id, id)
    references public.trivias (id, event_id) on delete set null (wall_trivia_id);

alter table public.trivias enable row level security;
alter table public.trivia_questions enable row level security;
alter table public.trivia_attempts enable row level security;
create policy "admin full access" on public.trivias
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin full access" on public.trivia_questions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin full access" on public.trivia_attempts
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.trivias, public.trivia_questions, public.trivia_attempts from anon;

-- ---------------------------------------------------------------------------
-- Pings. Every press, verdict and host action changes the trivia's own row, so one trigger
-- covers them all.
-- ---------------------------------------------------------------------------
create or replace function public.ping_trivia_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.ping_wall(coalesce(new.event_id, old.event_id), 'trivia');
  return null;
end;
$$;

create trigger trivias_ping after insert or update or delete on public.trivias
  for each row execute function public.ping_trivia_change();

-- As in 0017, with the trivia on screen.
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
     or new.wall_trivia_id is distinct from old.wall_trivia_id
     or new.wall_split_id is distinct from old.wall_split_id
     or new.wall_prize_id is distinct from old.wall_prize_id then
    perform public.ping_wall(new.id, 'wall_mode');
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Derived, never stored
-- ---------------------------------------------------------------------------

-- The question a trivia is on.
create or replace function public.trivia_current_question(p_trivia_id uuid)
returns public.trivia_questions
language sql
stable
security definer
set search_path = ''
as $$
  select q.*
  from public.trivias t
  join public.trivia_questions q on q.trivia_id = t.id and q.position = t.current_index
  where t.id = p_trivia_id
$$;

-- The last guest to win the button on a question: answering, or already marked.
create or replace function public.trivia_last_attempt(p_question_id uuid)
returns public.trivia_attempts
language sql
stable
security definer
set search_path = ''
as $$
  select a.*
  from public.trivia_attempts a
  where a.question_id = p_question_id
  order by a.pressed_at desc
  limit 1
$$;

create or replace function public.trivia_board(p_trivia_id uuid)
returns table (guest_id uuid, correct integer, rank integer)
language sql
stable
security definer
set search_path = ''
as $$
  select a.guest_id, count(*)::integer, rank() over (order by count(*) desc)::integer
  from public.trivia_attempts a
  where a.trivia_id = p_trivia_id and a.correct
  group by a.guest_id
$$;

-- ---------------------------------------------------------------------------
-- The host
-- ---------------------------------------------------------------------------

-- Creates a trivia (p_trivia_id null) or rewrites a draft, questions included.
create or replace function public.save_trivia(
  p_event_id uuid, p_trivia_id uuid, p_title text, p_answer_mode text, p_questions jsonb
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_trivia_id uuid := p_trivia_id;
  v_title text := trim(coalesce(p_title, ''));
  v_question jsonb;
  v_position integer := 0;
  v_prompt text;
  v_choices text[];
  v_correct integer;
  v_answer text;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  if char_length(v_title) not between 1 and 120
     or p_answer_mode is null or p_answer_mode not in ('phone', 'host')
     or jsonb_typeof(p_questions) is distinct from 'array'
     or jsonb_array_length(p_questions) not between 1 and 50 then
    raise exception 'trivia_invalid';
  end if;

  if v_trivia_id is null then
    insert into public.trivias (event_id, title, answer_mode)
    values (p_event_id, v_title, p_answer_mode) returning id into v_trivia_id;
  else
    update public.trivias set title = v_title, answer_mode = p_answer_mode
    where id = v_trivia_id and event_id = p_event_id and status = 'draft';
    if not found then
      raise exception 'trivia_not_draft';
    end if;
    delete from public.trivia_questions where trivia_id = v_trivia_id;
  end if;

  for v_question in select value from jsonb_array_elements(p_questions) loop
    v_prompt := trim(coalesce(v_question ->> 'prompt', ''));
    v_choices := null;
    v_correct := null;
    v_answer := null;
    if char_length(v_prompt) not between 1 and 200 then
      raise exception 'trivia_invalid';
    end if;
    if p_answer_mode = 'phone' then
      if jsonb_typeof(v_question -> 'choices') is distinct from 'array' then
        raise exception 'trivia_invalid';
      end if;
      select array_agg(trim(c) order by n) into v_choices
      from jsonb_array_elements_text(v_question -> 'choices') with ordinality as t(c, n);
      v_correct := (v_question ->> 'correct')::integer;
      if coalesce(array_length(v_choices, 1), 0) not between 2 and 4
         or exists (select 1 from unnest(v_choices) c where char_length(c) not between 1 and 100)
         or v_correct is null or v_correct < 0 or v_correct >= array_length(v_choices, 1) then
        raise exception 'trivia_invalid';
      end if;
    else
      v_answer := trim(coalesce(v_question ->> 'answer', ''));
      if char_length(v_answer) not between 1 and 100 then
        raise exception 'trivia_invalid';
      end if;
    end if;
    insert into public.trivia_questions (trivia_id, position, prompt, choices, correct_index, answer)
    values (v_trivia_id, v_position, v_prompt, v_choices, v_correct, v_answer);
    v_position := v_position + 1;
  end loop;

  return v_trivia_id;
end;
$$;

-- Moves a trivia along. p_expected_step is the step the host's screen shows: a second tap,
-- or a tap made just as somebody pressed the button, is refused rather than applied to
-- whatever came next. Every path takes the trivia's row lock first, as do the guests' own.
create or replace function public.trivia_control(p_trivia_id uuid, p_action text, p_expected_step integer default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_trivia public.trivias%rowtype;
  v_question public.trivia_questions%rowtype;
  v_last public.trivia_attempts%rowtype;
  v_count integer;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  select * into v_trivia from public.trivias where id = p_trivia_id for update;
  if not found then
    raise exception 'trivia_not_found';
  end if;
  select count(*) into v_count from public.trivia_questions where trivia_id = p_trivia_id;

  if p_action = 'start' then
    if v_trivia.status = 'live' then
      return;
    end if;
    if v_trivia.status <> 'draft' or v_count = 0 then
      raise exception 'trivia_step_changed';
    end if;
    begin
      update public.trivias set status = 'live', current_index = 0, phase = 'ready', step = step + 1
      where id = p_trivia_id;
    exception when unique_violation then
      raise exception 'trivia_already_live';
    end;
    return;
  elsif p_action = 'reset' then
    delete from public.trivia_attempts where trivia_id = p_trivia_id;
    update public.trivias
    set status = 'draft', current_index = null, phase = null, finished_at = null, step = step + 1
    where id = p_trivia_id;
    return;
  elsif p_action = 'finish' then
    if v_trivia.status = 'finished' then
      return;
    end if;
    if v_trivia.status <> 'live' then
      raise exception 'trivia_step_changed';
    end if;
    update public.trivias
    set status = 'finished', current_index = null, phase = null, finished_at = now(), step = step + 1
    where id = p_trivia_id;
    return;
  end if;

  if v_trivia.status <> 'live' or v_trivia.step is distinct from p_expected_step then
    raise exception 'trivia_step_changed';
  end if;
  v_question := public.trivia_current_question(p_trivia_id);
  v_last := public.trivia_last_attempt(v_question.id);

  if p_action = 'open' then
    -- The first question, or the same one again for those who haven't tried it. A guest who
    -- had the floor and never answered has had their go.
    if v_trivia.phase not in ('ready', 'closed') then
      raise exception 'trivia_step_changed';
    end if;
    update public.trivia_attempts set correct = false where question_id = v_question.id and correct is null;
    update public.trivias set phase = 'open', step = step + 1 where id = p_trivia_id;

  elsif p_action in ('correct', 'incorrect') then
    -- Also puts right a verdict tapped by mistake, for as long as the question is up.
    if v_trivia.phase not in ('closed', 'reveal') or v_last.guest_id is null then
      raise exception 'trivia_nobody_answering';
    end if;
    update public.trivia_attempts set correct = (p_action = 'correct')
    where question_id = v_last.question_id and guest_id = v_last.guest_id;
    update public.trivias
    set phase = case when p_action = 'correct' then 'reveal' else 'closed' end, step = step + 1
    where id = p_trivia_id;

  elsif p_action in ('reveal', 'next') then
    if v_last.guest_id is not null and v_last.correct is null then
      raise exception 'trivia_mark_first';
    end if;
    if p_action = 'reveal' then
      if v_trivia.phase not in ('open', 'closed') then
        raise exception 'trivia_step_changed';
      end if;
      update public.trivias set phase = 'reveal', step = step + 1 where id = p_trivia_id;
    else
      if v_trivia.phase not in ('closed', 'reveal') then
        raise exception 'trivia_step_changed';
      end if;
      if v_trivia.current_index + 1 >= v_count then
        raise exception 'trivia_no_more_questions';
      end if;
      update public.trivias set current_index = current_index + 1, phase = 'open', step = step + 1
      where id = p_trivia_id;
    end if;

  else
    raise exception 'trivia_step_changed';
  end if;
end;
$$;

-- Where a running trivia stands, with full names: only the signed-in host sees this.
create or replace function public.admin_trivia_state(p_trivia_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_trivia public.trivias%rowtype;
  v_question public.trivia_questions%rowtype;
  v_last public.trivia_attempts%rowtype;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  select * into v_trivia from public.trivias where id = p_trivia_id;
  if not found then
    raise exception 'trivia_not_found';
  end if;
  v_question := public.trivia_current_question(p_trivia_id);
  v_last := public.trivia_last_attempt(v_question.id);
  return jsonb_build_object(
    'step', v_trivia.step,
    'index', v_trivia.current_index,
    'phase', v_trivia.phase,
    'players', (select count(*) from public.check_ins c where c.event_id = v_trivia.event_id),
    'floor', case when v_trivia.phase in ('closed', 'reveal') and v_last.guest_id is not null then jsonb_build_object(
      'name', (select g.full_name from public.guests g where g.id = v_last.guest_id),
      'choice', v_last.choice_index,
      'correct', v_last.correct
    ) end,
    'missed', coalesce((
      select jsonb_agg(g.full_name order by a.pressed_at)
      from public.trivia_attempts a
      join public.guests g on g.id = a.guest_id
      where a.question_id = v_question.id and a.correct = false
    ), '[]'::jsonb),
    'results', coalesce((
      select jsonb_agg(jsonb_build_object('name', g.full_name, 'correct', b.correct, 'rank', b.rank)
        order by b.rank, g.full_name)
      from public.trivia_board(p_trivia_id) b
      join public.guests g on g.id = b.guest_id
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Guests
-- ---------------------------------------------------------------------------

-- The event's trivia to show: the live one, else one that finished in the last hour.
create or replace function public.current_trivia(p_event_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.id
  from public.trivias t
  where t.event_id = p_event_id
    and (t.status = 'live' or (t.status = 'finished' and t.finished_at > now() - interval '1 hour'))
  order by (t.status = 'live') desc, t.finished_at desc nulls last
  limit 1
$$;

-- What a guest's phone shows. The choices go only to the guest who has the floor, and the
-- answer to nobody before the reveal, or opening the button again would be pointless.
create or replace function public.hub_trivia(p_slug text, p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_guest_id uuid;
  v_trivia public.trivias%rowtype;
  v_question public.trivia_questions%rowtype;
  v_last public.trivia_attempts%rowtype;
  v_total integer;
  v_mine boolean;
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
  select * into v_trivia from public.trivias where id = public.current_trivia(v_event.id);
  if not found then
    return null;
  end if;

  select count(*) into v_total from public.trivia_questions where trivia_id = v_trivia.id;
  if v_trivia.status = 'finished' then
    return jsonb_build_object(
      'title', v_trivia.title, 'status', 'finished', 'total', v_total,
      'my_correct', coalesce((select b.correct from public.trivia_board(v_trivia.id) b where b.guest_id = v_guest_id), 0)
    );
  end if;
  -- Nothing about the question itself leaks before the host opens it.
  if v_trivia.phase = 'ready' then
    return jsonb_build_object('title', v_trivia.title, 'status', 'ready', 'total', v_total);
  end if;

  v_question := public.trivia_current_question(v_trivia.id);
  if v_trivia.phase in ('closed', 'reveal') then
    v_last := public.trivia_last_attempt(v_question.id);
  end if;
  v_mine := coalesce(v_last.guest_id = v_guest_id, false);
  return jsonb_build_object(
    'title', v_trivia.title,
    'status', 'live',
    'total', v_total,
    'index', v_trivia.current_index,
    'phase', v_trivia.phase,
    'answer_mode', v_trivia.answer_mode,
    'question_id', v_question.id,
    'prompt', v_question.prompt,
    'holder', (select public.display_name(g.full_name) from public.guests g where g.id = v_last.guest_id),
    'mine', v_mine,
    'verdict', v_last.correct,
    'missed', exists (
      select 1 from public.trivia_attempts a
      where a.question_id = v_question.id and a.guest_id = v_guest_id and a.correct = false
    ),
    'choices', case when v_mine and v_trivia.phase = 'closed' and v_last.correct is null
      then to_jsonb(v_question.choices) end,
    'answer', case when v_trivia.phase = 'reveal'
      then coalesce(v_question.answer, v_question.choices[v_question.correct_index + 1]) end
  );
end;
$$;

-- The guest behind a ticket, if they may take part right now.
create or replace function public.trivia_guest(p_slug text, p_token text)
returns table (guest_id uuid, event_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  select e.id into event_id from public.events e where e.slug = p_slug and e.status = 'open';
  if not found then
    raise exception 'event_not_found';
  end if;
  select g.id into guest_id from public.guests g where g.event_id = trivia_guest.event_id and g.ticket_token = p_token;
  if not found then
    raise exception 'ticket_unknown';
  end if;
  if not exists (select 1 from public.check_ins c where c.guest_id = trivia_guest.guest_id) then
    raise exception 'not_checked_in';
  end if;
  return next;
end;
$$;

-- True when this guest now has the floor. Being beaten to it is an ordinary outcome, not an
-- error. The lock lets presses through one at a time, and each one that waited checks the
-- phase again, so only the first finds the button still open.
create or replace function public.buzz_trivia(p_slug text, p_token text, p_question_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_guest record;
  v_trivia public.trivias%rowtype;
begin
  select * into v_guest from public.trivia_guest(p_slug, p_token);
  select t.* into v_trivia
  from public.trivias t
  where t.event_id = v_guest.event_id and t.status = 'live' and t.phase = 'open'
    and t.current_index = (
      select q.position from public.trivia_questions q where q.id = p_question_id and q.trivia_id = t.id
    )
  for update of t;
  if not found then
    -- A press sent twice on a weak signal still counts for the guest who won.
    return exists (
      select 1 from public.trivia_attempts a
      where a.question_id = p_question_id and a.guest_id = v_guest.guest_id and a.correct is null
    );
  end if;
  insert into public.trivia_attempts (question_id, trivia_id, guest_id, event_id)
  values (p_question_id, v_trivia.id, v_guest.guest_id, v_guest.event_id)
  on conflict (question_id, guest_id) do nothing;
  if not found then
    raise exception 'trivia_already_tried';
  end if;
  update public.trivias set phase = 'closed', step = step + 1 where id = v_trivia.id;
  return true;
end;
$$;

-- The guest with the floor picks a choice, once.
create or replace function public.answer_trivia(p_slug text, p_token text, p_question_id uuid, p_choice integer)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_guest record;
  v_trivia public.trivias%rowtype;
  v_question public.trivia_questions%rowtype;
  v_correct boolean;
begin
  select * into v_guest from public.trivia_guest(p_slug, p_token);
  select t.* into v_trivia
  from public.trivias t
  where t.event_id = v_guest.event_id and t.status = 'live'
  for update of t;
  v_question := public.trivia_current_question(v_trivia.id);
  if v_question.id is distinct from p_question_id or v_trivia.phase is distinct from 'closed' or v_question.choices is null then
    raise exception 'trivia_turn_over';
  end if;
  if p_choice is null or p_choice < 0 or p_choice >= array_length(v_question.choices, 1) then
    raise exception 'quiz_choice_invalid';
  end if;
  v_correct := p_choice = v_question.correct_index;
  update public.trivia_attempts set choice_index = p_choice, correct = v_correct
  where question_id = p_question_id and guest_id = v_guest.guest_id and correct is null;
  if not found then
    raise exception 'trivia_turn_over';
  end if;
  update public.trivias
  set phase = case when v_correct then 'reveal' else 'closed' end, step = step + 1
  where id = v_trivia.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- The main screen
-- ---------------------------------------------------------------------------
create or replace function public.wall_trivia(p_trivia_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_trivia public.trivias%rowtype;
  v_question public.trivia_questions%rowtype;
  v_last public.trivia_attempts%rowtype;
  v_total integer;
begin
  select * into v_trivia from public.trivias where id = p_trivia_id and status <> 'draft';
  if not found then
    return null;
  end if;
  select count(*) into v_total from public.trivia_questions where trivia_id = v_trivia.id;

  if v_trivia.status = 'finished' then
    return jsonb_build_object(
      'title', v_trivia.title, 'status', 'finished', 'total', v_total,
      'board', coalesce((
        select jsonb_agg(jsonb_build_object('name', public.display_name(g.full_name), 'correct', b.correct, 'rank', b.rank)
          order by b.rank, public.display_name(g.full_name))
        from (select * from public.trivia_board(v_trivia.id) order by rank limit 10) b
        join public.guests g on g.id = b.guest_id
      ), '[]'::jsonb)
    );
  end if;
  if v_trivia.phase = 'ready' then
    return jsonb_build_object('title', v_trivia.title, 'status', 'ready', 'total', v_total);
  end if;

  v_question := public.trivia_current_question(v_trivia.id);
  if v_trivia.phase in ('closed', 'reveal') then
    v_last := public.trivia_last_attempt(v_question.id);
  end if;
  return jsonb_build_object(
    'title', v_trivia.title,
    'status', 'live',
    'total', v_total,
    'index', v_trivia.current_index,
    'phase', v_trivia.phase,
    'answer_mode', v_trivia.answer_mode,
    'prompt', v_question.prompt,
    'choices', to_jsonb(v_question.choices),
    -- How many have had their go, so the screen can tell one turn from the next.
    'attempts', (select count(*) from public.trivia_attempts a where a.question_id = v_question.id),
    'holder', (select public.display_name(g.full_name) from public.guests g where g.id = v_last.guest_id),
    'verdict', v_last.correct,
    'said', v_question.choices[v_last.choice_index + 1],
    'answer', case when v_trivia.phase = 'reveal'
      then coalesce(v_question.answer, v_question.choices[v_question.correct_index + 1]) end
  );
end;
$$;

-- As in 0017, with 'trivia' added.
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
      when e.wall_mode = 'trivia' and public.wall_trivia(e.wall_trivia_id) is not null then 'trivia'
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
    'trivia', case when e.wall_mode = 'trivia' then public.wall_trivia(e.wall_trivia_id) end,
    'extra', public.wall_extra(e.id, e.wall_mode, e.wall_split_id)
  )
  from public.events e
  left join public.polls p on p.id = e.wall_poll_id and p.status <> 'draft'
  where e.slug = p_slug and e.status <> 'draft'
$$;

-- Helpers for the functions above; nobody calls them directly.
revoke execute on function public.ping_trivia_change() from public, anon, authenticated;
revoke execute on function public.trivia_current_question(uuid) from public, anon, authenticated;
revoke execute on function public.trivia_last_attempt(uuid) from public, anon, authenticated;
revoke execute on function public.trivia_board(uuid) from public, anon, authenticated;
revoke execute on function public.current_trivia(uuid) from public, anon, authenticated;
revoke execute on function public.trivia_guest(text, text) from public, anon, authenticated;
revoke execute on function public.wall_trivia(uuid) from public, anon, authenticated;

revoke execute on function public.save_trivia(uuid, uuid, text, text, jsonb) from public, anon;
revoke execute on function public.trivia_control(uuid, text, integer) from public, anon;
revoke execute on function public.admin_trivia_state(uuid) from public, anon;
grant execute on function public.save_trivia(uuid, uuid, text, text, jsonb) to authenticated;
grant execute on function public.trivia_control(uuid, text, integer) to authenticated;
grant execute on function public.admin_trivia_state(uuid) to authenticated;

revoke execute on function public.hub_trivia(text, text) from public;
revoke execute on function public.buzz_trivia(text, text, uuid) from public;
revoke execute on function public.answer_trivia(text, text, uuid, integer) from public;
grant execute on function public.hub_trivia(text, text) to anon, authenticated;
grant execute on function public.buzz_trivia(text, text, uuid) to anon, authenticated;
grant execute on function public.answer_trivia(text, text, uuid, integer) to anon, authenticated;
