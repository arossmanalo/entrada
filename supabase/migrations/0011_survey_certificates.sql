-- Phase 2, part 9: feedback survey and attendance certificates. Both still work after the
-- event is closed, which is when they're usually wanted. Additive only.

alter table public.events
  add column survey_status text not null default 'off' check (survey_status in ('off', 'open', 'closed')),
  add column certificates_enabled boolean not null default false;

create table public.survey_questions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  kind text not null check (kind in ('rating', 'text')),
  prompt text not null check (char_length(prompt) between 1 and 200),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, event_id)
);

-- Answers are kept without being shown next to names anywhere.
create table public.survey_responses (
  question_id uuid not null,
  guest_id uuid not null,
  event_id uuid not null,
  rating integer check (rating between 1 and 5),
  comment text check (char_length(comment) between 1 and 1000),
  answered_at timestamptz not null default now(),
  primary key (question_id, guest_id),
  check (rating is not null or comment is not null),
  foreign key (question_id, event_id) references public.survey_questions (id, event_id) on delete cascade,
  foreign key (guest_id, event_id) references public.guests (id, event_id) on delete cascade
);

alter table public.survey_questions enable row level security;
alter table public.survey_responses enable row level security;
create policy "admin full access" on public.survey_questions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin full access" on public.survey_responses
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.survey_questions, public.survey_responses from anon;

-- The checked-in guest holding this ticket, for an event that is open or closed.
create or replace function public.after_event_guest(p_slug text, p_token text)
returns table (event_id uuid, guest_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_guest_id uuid;
begin
  select e.id into v_event_id from public.events e where e.slug = p_slug and e.status <> 'draft';
  if v_event_id is null then
    raise exception 'event_not_found';
  end if;
  select g.id into v_guest_id from public.guests g where g.event_id = v_event_id and g.ticket_token = p_token;
  if v_guest_id is null then
    raise exception 'ticket_unknown';
  end if;
  if not exists (select 1 from public.check_ins c where c.guest_id = v_guest_id) then
    raise exception 'not_checked_in';
  end if;
  return query select v_event_id, v_guest_id;
end;
$$;

-- p_answers: [{ "question_id": uuid, "rating": 1-5 | null, "comment": text | null }, ...].
-- Re-sending replaces earlier answers; an answer with neither part removes it.
create or replace function public.submit_survey(p_slug text, p_token text, p_answers jsonb)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_guest_id uuid;
  v_answer jsonb;
  v_question public.survey_questions%rowtype;
  v_rating integer;
  v_comment text;
  v_saved integer := 0;
begin
  select g.event_id, g.guest_id into v_event_id, v_guest_id from public.after_event_guest(p_slug, p_token) g;
  if (select survey_status from public.events where id = v_event_id) <> 'open' then
    raise exception 'survey_closed';
  end if;
  if jsonb_typeof(p_answers) <> 'array' or jsonb_array_length(p_answers) > 50 then
    raise exception 'survey_invalid';
  end if;

  for v_answer in select value from jsonb_array_elements(p_answers) loop
    select * into v_question from public.survey_questions q
    where q.id = (v_answer ->> 'question_id')::uuid and q.event_id = v_event_id;
    if not found then
      raise exception 'survey_invalid';
    end if;
    v_rating := case when v_question.kind = 'rating' then (v_answer ->> 'rating')::integer end;
    v_comment := case when v_question.kind = 'text' then nullif(trim(coalesce(v_answer ->> 'comment', '')), '') end;
    if (v_rating is not null and v_rating not between 1 and 5) or char_length(v_comment) > 1000 then
      raise exception 'survey_invalid';
    end if;
    if v_rating is null and v_comment is null then
      delete from public.survey_responses r where r.question_id = v_question.id and r.guest_id = v_guest_id;
    else
      insert into public.survey_responses (question_id, guest_id, event_id, rating, comment)
      values (v_question.id, v_guest_id, v_event_id, v_rating, v_comment)
      on conflict (question_id, guest_id)
      do update set rating = excluded.rating, comment = excluded.comment, answered_at = now();
      v_saved := v_saved + 1;
    end if;
  end loop;
  return v_saved;
end;
$$;

create or replace function public.guest_survey(p_event_id uuid, p_guest_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'status', e.survey_status,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'kind', q.kind, 'prompt', q.prompt, 'my_rating', r.rating, 'my_comment', r.comment
      ) order by q.sort_order, q.created_at)
      from public.survey_questions q
      left join public.survey_responses r on r.question_id = q.id and r.guest_id = p_guest_id
      where q.event_id = e.id
    ), '[]'::jsonb)
  )
  from public.events e
  where e.id = p_event_id and e.survey_status <> 'off'
$$;

-- Everything the phone needs to draw the guest's certificate.
create or replace function public.guest_certificate(p_event_id uuid, p_guest_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'full_name', g.full_name,
    'event_name', e.name,
    'starts_at', e.starts_at,
    'timezone', e.timezone,
    'venue', e.venue,
    'theme', e.theme,
    'logo_path', e.logo_path,
    'checked_in_at', c.checked_in_at
  )
  from public.events e
  join public.guests g on g.event_id = e.id and g.id = p_guest_id
  join public.check_ins c on c.guest_id = g.id
  where e.id = p_event_id and e.certificates_enabled
$$;

-- Summary for the admin: counts and averages per question, comments without names.
create or replace function public.admin_survey_results(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', q.id,
      'kind', q.kind,
      'prompt', q.prompt,
      'responses', (select count(*) from public.survey_responses r where r.question_id = q.id),
      'average', (select round(avg(r.rating), 2) from public.survey_responses r where r.question_id = q.id),
      'counts', case when q.kind = 'rating' then (
        select jsonb_agg((select count(*) from public.survey_responses r
                          where r.question_id = q.id and r.rating = n) order by n)
        from generate_series(1, 5) n
      ) end,
      'comments', case when q.kind = 'text' then coalesce((
        select jsonb_agg(r.comment order by r.answered_at)
        from public.survey_responses r where r.question_id = q.id
      ), '[]'::jsonb) end
    ) order by q.sort_order, q.created_at)
    from public.survey_questions q
    where q.event_id = p_event_id
  ), '[]'::jsonb);
end;
$$;

revoke execute on function public.after_event_guest(text, text) from public, anon, authenticated;
revoke execute on function public.guest_survey(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.guest_certificate(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.submit_survey(text, text, jsonb) from public;
revoke execute on function public.admin_survey_results(uuid) from public, anon;
grant execute on function public.submit_survey(text, text, jsonb) to anon, authenticated;
grant execute on function public.admin_survey_results(uuid) to authenticated;
