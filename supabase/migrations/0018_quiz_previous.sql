-- The host can step back through a running quiz. Going back only shows an earlier
-- question's answer and results again: answering never reopens, because each guest's
-- score depends on when they answered the first time. The quiz remembers how far it got,
-- so stepping forward again shows results until it reaches a question nobody has seen.

alter table public.quizzes add column reached_index integer check (reached_index >= 0);
update public.quizzes set reached_index = current_index where status = 'live';

-- As in 0005, with `next` going back over played questions as results only.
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
  v_next integer;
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
      set status = 'live', current_index = 0, reached_index = 0, phase = 'question', question_started_at = now()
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
    -- A second tap after the first already moved on.
    if v_quiz.status = 'live' and v_quiz.current_index = p_expected_index + 1 then
      return;
    end if;
    if v_quiz.status <> 'live' or v_quiz.current_index is distinct from p_expected_index or v_quiz.phase <> 'reveal' then
      raise exception 'quiz_step_changed';
    end if;
    v_next := v_quiz.current_index + 1;
    if v_next >= v_count then
      raise exception 'quiz_no_more_questions';
    end if;
    if v_next <= coalesce(v_quiz.reached_index, v_quiz.current_index) then
      -- Already played: show its results again, keep its clock and its answers.
      update public.quizzes set current_index = v_next, phase = 'reveal' where id = p_quiz_id;
    else
      update public.quizzes
      set current_index = v_next, reached_index = v_next, phase = 'question', question_started_at = now()
      where id = p_quiz_id;
    end if;

  elsif p_action = 'finish' then
    if v_quiz.status = 'finished' then
      return;
    end if;
    if v_quiz.status <> 'live' then
      raise exception 'quiz_step_changed';
    end if;
    update public.quizzes
    set status = 'finished', current_index = null, reached_index = null, phase = null,
      question_started_at = null, finished_at = now()
    where id = p_quiz_id;

  elsif p_action = 'reset' then
    delete from public.quiz_answers where quiz_id = p_quiz_id;
    update public.quizzes
    set status = 'draft', current_index = null, reached_index = null, phase = null,
      question_started_at = null, finished_at = null
    where id = p_quiz_id;

  else
    raise exception 'quiz_step_changed';
  end if;
end;
$$;

-- Back one question, to its results. Refused while a question is still open, so nobody
-- loses the chance to answer it, and on the first question.
create function public.quiz_back(p_quiz_id uuid, p_expected_index integer)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_quiz public.quizzes%rowtype;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  select * into v_quiz from public.quizzes where id = p_quiz_id for update;
  if not found then
    raise exception 'quiz_not_found';
  end if;
  -- A second tap after the first already went back.
  if v_quiz.status = 'live' and v_quiz.current_index = p_expected_index - 1 and v_quiz.phase = 'reveal' then
    return;
  end if;
  if v_quiz.status <> 'live' or v_quiz.current_index is distinct from p_expected_index then
    raise exception 'quiz_step_changed';
  end if;
  if v_quiz.phase = 'question' then
    raise exception 'quiz_question_open';
  end if;
  if v_quiz.current_index = 0 then
    raise exception 'quiz_no_previous';
  end if;
  update public.quizzes
  set current_index = current_index - 1, phase = 'reveal',
    reached_index = greatest(coalesce(reached_index, current_index), current_index)
  where id = p_quiz_id;
end;
$$;

revoke execute on function public.quiz_back(uuid, integer) from public, anon;
grant execute on function public.quiz_back(uuid, integer) to authenticated;
