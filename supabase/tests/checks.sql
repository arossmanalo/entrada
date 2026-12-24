-- Access and raffle checks. Run after stubs.sql and the migrations on a scratch database:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/checks.sql
-- Each block raises an exception (and stops the run) if a check fails.

\set QUIET on
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b');
insert into public.app_admins (user_id) values ('00000000-0000-0000-0000-00000000000a');

-- Seed as admin.
set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); end $$;
insert into public.events (id, slug, name, status) values
  ('10000000-0000-0000-0000-000000000001', 'open-night', 'Open night', 'open'),
  ('10000000-0000-0000-0000-000000000002', 'secret-draft', 'Draft', 'draft'),
  ('10000000-0000-0000-0000-000000000003', 'done-event', 'Done', 'closed');
insert into public.guests (id, event_id, full_name, email, group_label, source) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'José Peña', null, 'Sales', 'imported'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Ana Cruz', 'ana@x.com', 'IT', 'imported'),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Ben Reyes', null, 'IT', 'imported'),
  ('20000000-0000-0000-0000-000000000009', '10000000-0000-0000-0000-000000000002', 'Draft Guest', null, null, 'imported');
reset role;
-- The venue QR's code, as the printed sign carries it. Guests on their phones are not
-- signed in, so the anonymous checks below run with no user at all.
do $$
begin
  perform set_config('test.code', checkin_code, false) from public.events where slug = 'open-night';
  perform set_config('test.done_code', checkin_code, false) from public.events where slug = 'done-event';
  perform set_config('request.jwt.claim.sub', '', false);
end $$;

-- 1. Anonymous users cannot read tables.
set role anon;
do $$
begin
  begin
    perform 1 from public.guests;
    raise exception 'FAIL: anon read guests';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.draws;
    raise exception 'FAIL: anon read draws';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.check_ins;
    raise exception 'FAIL: anon read check_ins';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.draw_winner('00000000-0000-0000-0000-000000000000', 'x');
    raise exception 'FAIL: anon can call draw_winner';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 2. Public event: draft is invisible, open shows no guest data.
do $$
declare v jsonb;
begin
  if public.public_event('secret-draft') is not null then raise exception 'FAIL: draft visible'; end if;
  v := public.public_event('open-night');
  if v ->> 'name' <> 'Open night' then raise exception 'FAIL: public_event %', v; end if;
  if v::text ilike '%Peña%' then raise exception 'FAIL: guest names leaked'; end if;
  if v::text like '%' || current_setting('test.code') || '%' then raise exception 'FAIL: check-in code leaked'; end if;
  if not (v ->> 'checkin_locked')::boolean then raise exception 'FAIL: check-in not marked locked %', v; end if;
end $$;

-- 3. Self check-in needs the venue QR's code; accent-insensitive match, idempotent; the
--    token goes only to the device that first checks a guest in.
do $$
declare v jsonb;
begin
  begin
    perform public.self_check_in('open-night', 'José Peña');
    raise exception 'FAIL: check-in without the venue code';
  exception when raise_exception then
    if sqlerrm <> 'checkin_code_invalid' then raise; end if;
  end;
  begin
    perform public.self_check_in('open-night', 'José Peña', null, current_setting('test.done_code'));
    raise exception 'FAIL: another event''s code accepted';
  exception when raise_exception then
    if sqlerrm <> 'checkin_code_invalid' then raise; end if;
  end;

  v := public.self_check_in('open-night', '  jose   PENA ', null, current_setting('test.code'));
  if (v ->> 'already_checked_in')::boolean or (v ->> 'registered_now')::boolean then
    raise exception 'FAIL: first self check-in %', v;
  end if;
  if v ->> 'ticket_token' is null then raise exception 'FAIL: first check-in got no ticket %', v; end if;
  if v ->> 'first_name' <> 'José' then raise exception 'FAIL: first name %', v; end if;

  v := public.self_check_in('open-night', 'José Peña', null, current_setting('test.code'));
  if not (v ->> 'already_checked_in')::boolean then raise exception 'FAIL: second check-in not idempotent %', v; end if;
  if v ->> 'ticket_token' is not null then raise exception 'FAIL: ticket handed to a second device'; end if;

  v := public.self_check_in('open-night', 'Someone', 'ANA@x.com', current_setting('test.code'));
  if (v ->> 'first_name') <> 'Ana' then raise exception 'FAIL: email match %', v; end if;

  v := public.self_check_in('open-night', 'Walk In Person', null, current_setting('test.code'));
  if not (v ->> 'registered_now')::boolean or v ->> 'ticket_token' is null then
    raise exception 'FAIL: walk-in registration %', v;
  end if;

  begin
    perform public.self_check_in('done-event', 'Late Person', null, current_setting('test.done_code'));
    raise exception 'FAIL: closed event accepted check-in';
  exception when raise_exception then
    if sqlerrm <> 'checkin_closed' then raise; end if;
  end;
  begin
    perform public.self_check_in('secret-draft', 'Draft Guest');
    raise exception 'FAIL: draft event accepted check-in';
  exception when raise_exception then
    if sqlerrm <> 'event_not_found' then raise; end if;
  end;
  begin
    perform public.self_check_in('open-night', 'x', null, current_setting('test.code'));
    raise exception 'FAIL: one-letter name accepted';
  exception when raise_exception then
    if sqlerrm <> 'name_invalid' then raise; end if;
  end;
end $$;
reset role;

do $$
begin
  if (select count(*) from public.check_ins where event_id = '10000000-0000-0000-0000-000000000001') <> 3 then
    raise exception 'FAIL: expected 3 check-ins';
  end if;
  if (select count(*) from realtime.sent where topic = 'wall:open-night') <> 3 then
    raise exception 'FAIL: expected 3 wall broadcasts';
  end if;
  if exists (select 1 from realtime.sent where payload::text ilike '%Peña%') then
    raise exception 'FAIL: broadcast carried a last name';
  end if;
end $$;

-- 4. A signed-in user who is not on the admin list sees nothing and cannot draw.
set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false); end $$;
do $$
begin
  if exists (select 1 from public.guests) then raise exception 'FAIL: non-admin reads guests'; end if;
  begin
    perform public.draw_winner('00000000-0000-0000-0000-000000000000', 'x');
    raise exception 'FAIL: non-admin drew';
  exception when raise_exception then
    if sqlerrm <> 'not_admin' then raise; end if;
  end;
end $$;

-- 5. Draws as admin.
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); end $$;
insert into public.prizes (id, event_id, name, quantity) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Grand prize', 1),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Mugs', 5);
insert into public.prizes (id, event_id, name, quantity, group_label) values
  ('30000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'IT only', 3, 'IT');

do $$
declare
  v jsonb;
  v_first uuid;
  v_second uuid;
begin
  -- The host types Ben's name (he has no phone): no code needed, even with guest
  -- self check-in switched off, and the host's device gets no token.
  update public.events set self_checkin_enabled = false where id = '10000000-0000-0000-0000-000000000001';
  v := public.self_check_in('open-night', 'Ben Reyes');
  if (v ->> 'already_checked_in')::boolean or v ->> 'ticket_token' is not null then
    raise exception 'FAIL: host check-in %', v;
  end if;
  v := public.self_check_in('open-night', 'Ben Reyes');
  if not (v ->> 'already_checked_in')::boolean then raise exception 'FAIL: host double check-in %', v; end if;
  if (select method from public.check_ins where guest_id = '20000000-0000-0000-0000-000000000003') <> 'staff' then
    raise exception 'FAIL: host check-in method';
  end if;
  update public.events set self_checkin_enabled = true where id = '10000000-0000-0000-0000-000000000001';

  -- Quantity 1: one draw, then exhausted.
  v := public.draw_winner('30000000-0000-0000-0000-000000000001', 'slot-reel');
  v_first := (v ->> 'guest_id')::uuid;
  if (v ->> 'pool_size')::int <> 4 then raise exception 'FAIL: pool size %', v; end if;
  begin
    perform public.draw_winner('30000000-0000-0000-0000-000000000001', 'slot-reel');
    raise exception 'FAIL: drew past quantity';
  exception when raise_exception then
    if sqlerrm <> 'prize_exhausted' then raise; end if;
  end;

  -- No-show: forfeit then redraw picks someone else.
  perform public.forfeit_draw((v ->> 'draw_id')::uuid);
  v := public.draw_winner('30000000-0000-0000-0000-000000000001', 'wheel');
  v_second := (v ->> 'guest_id')::uuid;
  if v_second = v_first then raise exception 'FAIL: forfeited guest redrawn for same prize'; end if;
  if (v ->> 'pool_size')::int <> 3 then raise exception 'FAIL: redraw pool %', v; end if;

  -- Previous winners excluded: 4 checked in, 1 winner -> 3 left for mugs.
  v := public.draw_winner('30000000-0000-0000-0000-000000000002', 'drum');
  if (v ->> 'pool_size')::int <> 3 then raise exception 'FAIL: exclude winners pool %', v; end if;
  if (v ->> 'guest_id')::uuid = v_second then raise exception 'FAIL: previous winner drawn again'; end if;
  perform public.draw_winner('30000000-0000-0000-0000-000000000002', 'drum');
  perform public.draw_winner('30000000-0000-0000-0000-000000000002', 'drum');
  begin
    perform public.draw_winner('30000000-0000-0000-0000-000000000002', 'drum');
    raise exception 'FAIL: empty pool still drew';
  exception when raise_exception then
    if sqlerrm <> 'pool_empty' then raise; end if;
  end;
end $$;

-- 6. Toggle off: winners can win again; group filter limits the pool.
update public.events set exclude_previous_winners = false where id = '10000000-0000-0000-0000-000000000001';
do $$
declare v jsonb;
begin
  v := public.draw_winner('30000000-0000-0000-0000-000000000003', 'cards');
  if (v ->> 'pool_size')::int <> 2 then raise exception 'FAIL: group pool %', v; end if;
  if v ->> 'group_label' <> 'IT' then raise exception 'FAIL: group winner %', v; end if;
end $$;
reset role;

-- 7. Self check-in off: guests are refused even with the code. The ticket-only ways in
--    are gone. Remy checks in by the venue QR and gets the token his phone keeps.
insert into public.guests (id, event_id, full_name, source) values
  ('20000000-0000-0000-0000-000000000021', '10000000-0000-0000-0000-000000000001', 'Remy Santos', 'imported'),
  ('20000000-0000-0000-0000-000000000022', '10000000-0000-0000-0000-000000000003', 'Closed Guest', 'imported');
do $$
begin
  perform set_config('test.remy', ticket_token, false) from public.guests where id = '20000000-0000-0000-0000-000000000021';
  perform set_config('test.closed', ticket_token, false) from public.guests where id = '20000000-0000-0000-0000-000000000022';
  perform set_config('test.draft', ticket_token, false) from public.guests where id = '20000000-0000-0000-0000-000000000009';
end $$;
update public.events set self_checkin_enabled = false where id = '10000000-0000-0000-0000-000000000001';
do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
set role anon;
do $$
begin
  perform public.self_check_in('open-night', 'Remy Santos', null, current_setting('test.code'));
  raise exception 'FAIL: guest checked in with self check-in off';
exception when raise_exception then
  if sqlerrm <> 'checkin_closed' then raise; end if;
end $$;
reset role;
update public.events set self_checkin_enabled = true where id = '10000000-0000-0000-0000-000000000001';
do $$
begin
  if to_regprocedure('public.self_check_in(text, text, text)') is not null
     or to_regprocedure('public.remembered_check_in(text, text)') is not null
     or to_regprocedure('public.public_ticket(text, text)') is not null
     or to_regprocedure('public.ticket_check_in(uuid, text)') is not null then
    raise exception 'FAIL: an old check-in function is still there';
  end if;
  if (select count(distinct checkin_code) from public.events) <> (select count(*) from public.events) then
    raise exception 'FAIL: events share a check-in code';
  end if;
end $$;
set role anon;
do $$
declare v jsonb;
begin
  v := public.self_check_in('open-night', 'Remy Santos', null, current_setting('test.code'));
  if v ->> 'ticket_token' <> current_setting('test.remy') or v ->> 'first_name' <> 'Remy' then
    raise exception 'FAIL: venue QR check-in %', v;
  end if;
end $$;
reset role;
do $$
begin
  if (select method from public.check_ins where guest_id = '20000000-0000-0000-0000-000000000021') <> 'self' then
    raise exception 'FAIL: venue QR check-in method';
  end if;
  if exists (select 1 from public.check_ins where guest_id = '20000000-0000-0000-0000-000000000022') then
    raise exception 'FAIL: closed-event guest checked in';
  end if;
end $$;

-- 8. Hub and polls: only checked-in guests of this event vote, once per poll, while it
--    is open; the wall gets counts only; anonymous users cannot read poll tables.
insert into public.polls (id, event_id, question, status) values
  ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Best dish?', 'open'),
  ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Still a draft', 'draft'),
  ('40000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000003', 'Other event', 'open');
insert into public.poll_options (id, poll_id, label, sort_order) values
  ('41000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'Lechon', 0),
  ('41000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001', 'Pancit', 1),
  ('41000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000002', 'Draft option', 0),
  ('41000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000003', 'Elsewhere', 0);
insert into public.guests (id, event_id, full_name, source) values
  ('20000000-0000-0000-0000-000000000023', '10000000-0000-0000-0000-000000000001', 'Nora Lim', 'imported');
do $$
begin
  perform set_config('test.nora', ticket_token, false) from public.guests where id = '20000000-0000-0000-0000-000000000023';
end $$;
delete from realtime.sent;

set role anon;
do $$
declare v jsonb;
begin
  begin
    perform 1 from public.polls;
    raise exception 'FAIL: anon read polls';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.poll_votes;
    raise exception 'FAIL: anon read poll_votes';
  exception when insufficient_privilege then null;
  end;

  if public.hub_state('open-night', repeat('0', 32)) is not null then raise exception 'FAIL: hub for unknown ticket'; end if;
  v := public.hub_state('open-night', current_setting('test.remy'));
  if not (v ->> 'checked_in')::boolean or jsonb_array_length(v -> 'polls') <> 1 then
    raise exception 'FAIL: hub state %', v;
  end if;
  if v -> 'polls' -> 0 ->> 'my_option_id' is not null then raise exception 'FAIL: vote before voting %', v; end if;
  v := public.hub_state('open-night', current_setting('test.nora'));
  if (v ->> 'checked_in')::boolean or jsonb_array_length(v -> 'polls') <> 0 then
    raise exception 'FAIL: hub showed polls before check-in %', v;
  end if;

  perform public.cast_vote('open-night', current_setting('test.remy'), '41000000-0000-0000-0000-000000000001');
  perform public.cast_vote('open-night', current_setting('test.remy'), '41000000-0000-0000-0000-000000000002');
  v := public.hub_state('open-night', current_setting('test.remy'));
  if v -> 'polls' -> 0 ->> 'my_option_id' <> '41000000-0000-0000-0000-000000000002' then
    raise exception 'FAIL: changed vote not kept %', v;
  end if;

  begin
    perform public.cast_vote('open-night', current_setting('test.nora'), '41000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: guest not checked in voted';
  exception when raise_exception then
    if sqlerrm <> 'not_checked_in' then raise; end if;
  end;
  begin
    perform public.cast_vote('open-night', repeat('0', 32), '41000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: unknown ticket voted';
  exception when raise_exception then
    if sqlerrm <> 'ticket_unknown' then raise; end if;
  end;
  begin
    perform public.cast_vote('open-night', current_setting('test.remy'), '41000000-0000-0000-0000-000000000003');
    raise exception 'FAIL: voted on a draft poll';
  exception when raise_exception then
    if sqlerrm <> 'poll_closed' then raise; end if;
  end;
  begin
    perform public.cast_vote('open-night', current_setting('test.remy'), '41000000-0000-0000-0000-000000000004');
    raise exception 'FAIL: voted on another event''s poll';
  exception when raise_exception then
    if sqlerrm <> 'option_invalid' then raise; end if;
  end;

  if public.public_wall('open-night') ->> 'mode' <> 'welcome' then raise exception 'FAIL: wall mode default'; end if;
  if public.public_wall('secret-draft') is not null then raise exception 'FAIL: draft wall visible'; end if;
end $$;
reset role;

do $$
begin
  if (select count(*) from public.poll_votes where poll_id = '40000000-0000-0000-0000-000000000001') <> 1 then
    raise exception 'FAIL: expected one vote row';
  end if;
  if not exists (select 1 from realtime.sent where topic = 'wall:open-night' and event = 'poll_vote' and payload = '{}'::jsonb) then
    raise exception 'FAIL: vote did not ping the wall';
  end if;
  begin
    update public.events set wall_poll_id = '40000000-0000-0000-0000-000000000003'
    where id = '10000000-0000-0000-0000-000000000001';
    raise exception 'FAIL: wall showed another event''s poll';
  exception when foreign_key_violation then null;
  end;
end $$;

update public.events set wall_mode = 'poll', wall_poll_id = '40000000-0000-0000-0000-000000000001'
where id = '10000000-0000-0000-0000-000000000001';
update public.polls set status = 'closed' where id = '40000000-0000-0000-0000-000000000001';

set role anon;
do $$
declare v jsonb;
begin
  v := public.public_wall('open-night');
  if v ->> 'mode' <> 'poll' or (v -> 'poll' ->> 'total')::int <> 1
     or (v -> 'poll' -> 'options' -> 1 ->> 'votes')::int <> 1 then
    raise exception 'FAIL: wall poll results %', v;
  end if;
  if v::text ilike '%Remy%' then raise exception 'FAIL: wall showed who voted'; end if;
  begin
    perform public.cast_vote('open-night', current_setting('test.remy'), '41000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: voted on a closed poll';
  exception when raise_exception then
    if sqlerrm <> 'poll_closed' then raise; end if;
  end;
end $$;
reset role;

do $$
begin
  if not exists (select 1 from realtime.sent where topic = 'wall:open-night' and event = 'wall_mode') then
    raise exception 'FAIL: wall mode change did not ping';
  end if;
end $$;

-- 9. Q&A: only checked-in guests ask, only while Q&A is open, with length and rate limits;
--    nobody else sees a question until it is approved; upvotes are one per guest;
--    the wall shows approved questions without names.
do $$
begin
  perform set_config('test.jose', ticket_token, false) from public.guests where id = '20000000-0000-0000-0000-000000000001';
end $$;
delete from realtime.sent;

set role anon;
do $$
begin
  begin
    perform 1 from public.questions;
    raise exception 'FAIL: anon read questions';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.ask_question('open-night', current_setting('test.remy'), 'Is Q&A on?');
    raise exception 'FAIL: asked while Q&A off';
  exception when raise_exception then
    if sqlerrm <> 'qna_closed' then raise; end if;
  end;
end $$;
reset role;

update public.events set qna_status = 'open' where id = '10000000-0000-0000-0000-000000000001';

set role anon;
do $$
declare v jsonb;
begin
  begin
    perform public.ask_question('open-night', current_setting('test.nora'), 'Not here yet?');
    raise exception 'FAIL: guest not checked in asked';
  exception when raise_exception then
    if sqlerrm <> 'not_checked_in' then raise; end if;
  end;
  begin
    perform public.ask_question('open-night', current_setting('test.jose'), repeat('x', 281));
    raise exception 'FAIL: overlong question accepted';
  exception when raise_exception then
    if sqlerrm <> 'question_invalid' then raise; end if;
  end;

  v := public.ask_question('open-night', current_setting('test.remy'), '  What   time is dinner? ');
  perform set_config('test.q1', v ->> 'id', false);
  begin
    perform public.ask_question('open-night', current_setting('test.remy'), 'And dessert?');
    raise exception 'FAIL: second question within 20 seconds';
  exception when raise_exception then
    if sqlerrm <> 'question_too_soon' then raise; end if;
  end;

  v := public.hub_state('open-night', current_setting('test.remy'));
  if v -> 'qna' ->> 'status' <> 'open' or jsonb_array_length(v -> 'qna' -> 'questions') <> 1
     or not (v -> 'qna' -> 'questions' -> 0 ->> 'mine')::boolean
     or v -> 'qna' -> 'questions' -> 0 ->> 'body' <> 'What time is dinner?' then
    raise exception 'FAIL: asker hub %', v;
  end if;
  v := public.hub_state('open-night', current_setting('test.jose'));
  if jsonb_array_length(v -> 'qna' -> 'questions') <> 0 then
    raise exception 'FAIL: pending question visible to others %', v;
  end if;
  begin
    perform public.vote_question('open-night', current_setting('test.jose'), current_setting('test.q1')::uuid, true);
    raise exception 'FAIL: upvoted a pending question';
  exception when raise_exception then
    if sqlerrm <> 'question_unavailable' then raise; end if;
  end;
end $$;
reset role;

update public.questions set status = 'approved' where id = current_setting('test.q1')::uuid;
update public.events set wall_mode = 'questions' where id = '10000000-0000-0000-0000-000000000001';

set role anon;
do $$
declare v jsonb;
begin
  perform public.vote_question('open-night', current_setting('test.jose'), current_setting('test.q1')::uuid, true);
  perform public.vote_question('open-night', current_setting('test.jose'), current_setting('test.q1')::uuid, true);
  v := public.hub_state('open-night', current_setting('test.jose'));
  if (v -> 'qna' -> 'questions' -> 0 ->> 'votes')::int <> 1 or not (v -> 'qna' -> 'questions' -> 0 ->> 'i_voted')::boolean
     or (v -> 'qna' -> 'questions' -> 0 ->> 'mine')::boolean then
    raise exception 'FAIL: upvote state %', v;
  end if;
  perform public.vote_question('open-night', current_setting('test.jose'), current_setting('test.q1')::uuid, false);
  v := public.hub_state('open-night', current_setting('test.jose'));
  if (v -> 'qna' -> 'questions' -> 0 ->> 'votes')::int <> 0 then raise exception 'FAIL: upvote not removed %', v; end if;
  perform public.vote_question('open-night', current_setting('test.jose'), current_setting('test.q1')::uuid, true);

  v := public.public_wall('open-night');
  if v ->> 'mode' <> 'questions' or v -> 'questions' -> 0 ->> 'body' <> 'What time is dinner?'
     or (v -> 'questions' -> 0 ->> 'votes')::int <> 1 then
    raise exception 'FAIL: wall questions %', v;
  end if;
  if v::text ilike '%Remy%' or v::text ilike '%José%' then raise exception 'FAIL: wall showed a name'; end if;
end $$;
reset role;

insert into public.questions (event_id, guest_id, body, created_at)
select '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Old question ' || n,
  now() - interval '1 hour'
from generate_series(1, 10) n;
update public.questions set status = 'hidden' where id = current_setting('test.q1')::uuid;

set role anon;
do $$
declare v jsonb;
begin
  begin
    perform public.ask_question('open-night', current_setting('test.jose'), 'One more question?');
    raise exception 'FAIL: asked past the limit';
  exception when raise_exception then
    if sqlerrm <> 'question_limit' then raise; end if;
  end;
  v := public.hub_state('open-night', current_setting('test.jose'));
  if v::text ilike '%What time is dinner%' then raise exception 'FAIL: hidden question still shown'; end if;
  if jsonb_array_length(public.public_wall('open-night') -> 'questions') <> 0 then
    raise exception 'FAIL: hidden question on the wall';
  end if;
end $$;
reset role;

do $$
begin
  if not exists (select 1 from realtime.sent where topic = 'wall:open-night' and event = 'qna' and payload = '{}'::jsonb) then
    raise exception 'FAIL: Q&A changes did not ping the wall';
  end if;
end $$;

-- 10. Quiz: the answer key never reaches phones or the wall before the reveal; answers are
--     one per guest, refused when late, not checked in or from another event; steps can't
--     be skipped by repeating them; ties share a rank; the wall shows short names only.
do $$
begin
  perform set_config('test.ana', ticket_token, false) from public.guests where id = '20000000-0000-0000-0000-000000000002';
end $$;
delete from realtime.sent;

set role anon;
do $$
begin
  begin
    perform 1 from public.quizzes;
    raise exception 'FAIL: anon read quizzes';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_quiz('10000000-0000-0000-0000-000000000001', null, 'Sneaky', '[]');
    raise exception 'FAIL: anon can call save_quiz';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false); end $$;
do $$
begin
  perform public.save_quiz('10000000-0000-0000-0000-000000000001', null, 'Not admin', '[{"prompt":"Q","choices":["a","b"],"correct":0}]');
  raise exception 'FAIL: non-admin saved a quiz';
exception when raise_exception then
  if sqlerrm <> 'not_admin' then raise; end if;
end $$;

do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); end $$;
do $$
declare v_id uuid;
begin
  begin
    perform public.save_quiz('10000000-0000-0000-0000-000000000001', null, 'Bad', '[{"prompt":"Q","choices":["only one"],"correct":0}]');
    raise exception 'FAIL: one-choice question accepted';
  exception when raise_exception then
    if sqlerrm <> 'quiz_invalid' then raise; end if;
  end;
  begin
    perform public.save_quiz('10000000-0000-0000-0000-000000000001', null, 'Bad', '[{"prompt":"Q","choices":["a","b"],"correct":2}]');
    raise exception 'FAIL: out-of-range answer key accepted';
  exception when raise_exception then
    if sqlerrm <> 'quiz_invalid' then raise; end if;
  end;

  v_id := public.save_quiz('10000000-0000-0000-0000-000000000001', null, 'Party trivia',
    '[{"prompt":"Capital of the Philippines?","choices":["Cebu","Manila","Davao"],"correct":1,"seconds":20},
      {"prompt":"2 + 2?","choices":["3","4"],"correct":1,"seconds":20}]');
  perform set_config('test.quiz', v_id::text, false);
  v_id := public.save_quiz('10000000-0000-0000-0000-000000000001', null, 'Second quiz',
    '[{"prompt":"Q","choices":["a","b"],"correct":0}]');
  perform set_config('test.quiz2', v_id::text, false);

  perform public.quiz_control(current_setting('test.quiz')::uuid, 'start');
  perform public.quiz_control(current_setting('test.quiz')::uuid, 'start');
  begin
    perform public.quiz_control(current_setting('test.quiz2')::uuid, 'start');
    raise exception 'FAIL: two quizzes live at once';
  exception when raise_exception then
    if sqlerrm <> 'quiz_already_live' then raise; end if;
  end;
end $$;
reset role;

update public.events set wall_mode = 'quiz', wall_quiz_id = current_setting('test.quiz')::uuid
where id = '10000000-0000-0000-0000-000000000001';
do $$
begin
  perform set_config('test.q1id', id::text, false) from public.quiz_questions
  where quiz_id = current_setting('test.quiz')::uuid and position = 0;
  perform set_config('test.q2id', id::text, false) from public.quiz_questions
  where quiz_id = current_setting('test.quiz')::uuid and position = 1;
  perform set_config('test.otherq', id::text, false) from public.quiz_questions
  where quiz_id = current_setting('test.quiz2')::uuid;
end $$;

set role anon;
do $$
declare v jsonb;
begin
  v := public.hub_quiz('open-night', current_setting('test.remy'));
  if v ->> 'prompt' <> 'Capital of the Philippines?' or (v ->> 'seconds_left')::numeric <= 0 then
    raise exception 'FAIL: hub quiz question %', v;
  end if;
  if v ->> 'correct_index' is not null then raise exception 'FAIL: answer key sent to a phone %', v; end if;
  v := public.public_wall('open-night');
  if v ->> 'mode' <> 'quiz' or v -> 'quiz' ->> 'correct_index' is not null or v -> 'quiz' ->> 'counts' is not null then
    raise exception 'FAIL: answer key or spread on the wall before reveal %', v;
  end if;

  perform public.answer_quiz('open-night', current_setting('test.remy'), current_setting('test.q1id')::uuid, 1);
  perform public.answer_quiz('open-night', current_setting('test.jose'), current_setting('test.q1id')::uuid, 1);
  perform public.answer_quiz('open-night', current_setting('test.ana'), current_setting('test.q1id')::uuid, 0);
  v := public.answer_quiz('open-night', current_setting('test.remy'), current_setting('test.q1id')::uuid, 2);
  if not (v ->> 'already_answered')::boolean then raise exception 'FAIL: second answer accepted %', v; end if;

  v := public.hub_quiz('open-night', current_setting('test.remy'));
  if (v ->> 'my_choice')::int <> 1 then raise exception 'FAIL: answer changed %', v; end if;
  if (v ->> 'my_score')::int <> 0 then raise exception 'FAIL: score leaked before reveal %', v; end if;

  begin
    perform public.answer_quiz('open-night', current_setting('test.nora'), current_setting('test.q1id')::uuid, 1);
    raise exception 'FAIL: guest not checked in answered';
  exception when raise_exception then
    if sqlerrm <> 'not_checked_in' then raise; end if;
  end;
  begin
    perform public.answer_quiz('open-night', repeat('0', 32), current_setting('test.q1id')::uuid, 1);
    raise exception 'FAIL: unknown ticket answered';
  exception when raise_exception then
    if sqlerrm <> 'ticket_unknown' then raise; end if;
  end;
  begin
    perform public.answer_quiz('open-night', current_setting('test.jose'), current_setting('test.otherq')::uuid, 0);
    raise exception 'FAIL: answered a question that is not open';
  exception when raise_exception then
    if sqlerrm <> 'quiz_question_closed' then raise; end if;
  end;
  begin
    perform public.answer_quiz('open-night', current_setting('test.jose'), current_setting('test.q2id')::uuid, 9);
    raise exception 'FAIL: answered ahead of the host';
  exception when raise_exception then
    if sqlerrm <> 'quiz_question_closed' then raise; end if;
  end;
end $$;
reset role;

-- Same speed for the two right answers, so they tie.
update public.quiz_answers set elapsed_ms = 1000 where question_id = current_setting('test.q1id')::uuid;

set role authenticated;
do $$
begin
  perform public.quiz_control(current_setting('test.quiz')::uuid, 'reveal', 0);
  perform public.quiz_control(current_setting('test.quiz')::uuid, 'reveal', 0);
end $$;
reset role;

set role anon;
do $$
declare v jsonb;
begin
  v := public.hub_quiz('open-night', current_setting('test.remy'));
  if (v ->> 'correct_index')::int <> 1 or (v ->> 'my_points')::int <> 975 or (v ->> 'my_score')::int <> 975
     or (v ->> 'my_rank')::int <> 1 then
    raise exception 'FAIL: reveal for a right answer %', v;
  end if;
  v := public.hub_quiz('open-night', current_setting('test.ana'));
  if (v ->> 'my_points')::int <> 0 or (v ->> 'my_rank')::int <> 3 then
    raise exception 'FAIL: reveal for a wrong answer %', v;
  end if;
  v := public.public_wall('open-night') -> 'quiz';
  if (v ->> 'correct_index')::int <> 1 or v -> 'counts' <> '[1, 2, 0]'::jsonb then
    raise exception 'FAIL: wall reveal %', v;
  end if;
end $$;
reset role;

set role authenticated;
do $$
begin
  perform public.quiz_control(current_setting('test.quiz')::uuid, 'next', 0);
  perform public.quiz_control(current_setting('test.quiz')::uuid, 'next', 0);
  if (select current_index from public.quizzes where id = current_setting('test.quiz')::uuid) <> 1 then
    raise exception 'FAIL: double next skipped a question';
  end if;
  begin
    perform public.quiz_control(current_setting('test.quiz')::uuid, 'reveal', 0);
    raise exception 'FAIL: stale reveal accepted';
  exception when raise_exception then
    if sqlerrm <> 'quiz_step_changed' then raise; end if;
  end;
end $$;
reset role;

update public.quizzes set question_started_at = now() - interval '30 seconds'
where id = current_setting('test.quiz')::uuid;

set role anon;
do $$
begin
  perform public.answer_quiz('open-night', current_setting('test.remy'), current_setting('test.q2id')::uuid, 1);
  raise exception 'FAIL: late answer accepted';
exception when raise_exception then
  if sqlerrm <> 'quiz_time_up' then raise; end if;
end $$;
reset role;

set role authenticated;
do $$
declare v jsonb;
begin
  perform public.quiz_control(current_setting('test.quiz')::uuid, 'finish');
  v := public.admin_quiz_state(current_setting('test.quiz')::uuid) -> 'results';
  if jsonb_array_length(v) <> 3 or v -> 0 ->> 'name' <> 'José Peña' then
    raise exception 'FAIL: admin results %', v;
  end if;
end $$;
reset role;

set role anon;
do $$
declare v jsonb;
begin
  v := public.public_wall('open-night') -> 'quiz';
  if v ->> 'status' <> 'finished'
     or v -> 'leaderboard' -> 0 ->> 'name' <> 'José P.' or (v -> 'leaderboard' -> 0 ->> 'rank')::int <> 1
     or v -> 'leaderboard' -> 1 ->> 'name' <> 'Remy S.' or (v -> 'leaderboard' -> 1 ->> 'rank')::int <> 1
     or (v -> 'leaderboard' -> 2 ->> 'rank')::int <> 3 then
    raise exception 'FAIL: wall leaderboard %', v;
  end if;
  if v::text ilike '%Santos%' or v::text ilike '%Peña%' then raise exception 'FAIL: full name on the wall'; end if;
  v := public.hub_quiz('open-night', current_setting('test.remy'));
  if v ->> 'status' <> 'finished' or (v ->> 'my_rank')::int <> 1 or (v ->> 'players')::int <> 3 then
    raise exception 'FAIL: finished hub %', v;
  end if;
end $$;
reset role;

delete from public.quizzes where id = current_setting('test.quiz2')::uuid;
do $$
begin
  if not exists (select 1 from realtime.sent where topic = 'wall:open-night' and event = 'quiz_answer') then
    raise exception 'FAIL: answers did not ping the wall';
  end if;
  if not exists (select 1 from realtime.sent where topic = 'wall:open-night' and event = 'quiz') then
    raise exception 'FAIL: quiz steps did not ping';
  end if;
end $$;

-- 11. Awards: counts stay secret until the reveal; only an admin reveals; revealing closes
--     voting and puts the award on the wall; ties name every winner.
insert into public.polls (id, event_id, question, status, kind) values
  ('42000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Best dressed', 'open', 'award'),
  ('42000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Best dancer', 'open', 'award'),
  ('42000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Not opened', 'draft', 'award');
insert into public.poll_options (id, poll_id, label, sort_order) values
  ('43000000-0000-0000-0000-000000000001', '42000000-0000-0000-0000-000000000001', 'Tita Baby', 0),
  ('43000000-0000-0000-0000-000000000002', '42000000-0000-0000-0000-000000000001', 'Kuya Jun', 1),
  ('43000000-0000-0000-0000-000000000003', '42000000-0000-0000-0000-000000000002', 'Lola', 0),
  ('43000000-0000-0000-0000-000000000004', '42000000-0000-0000-0000-000000000002', 'Lolo', 1);
update public.events set wall_mode = 'poll', wall_poll_id = '42000000-0000-0000-0000-000000000001'
where id = '10000000-0000-0000-0000-000000000001';

set role anon;
do $$
declare v jsonb;
begin
  perform public.cast_vote('open-night', current_setting('test.remy'), '43000000-0000-0000-0000-000000000001');
  perform public.cast_vote('open-night', current_setting('test.jose'), '43000000-0000-0000-0000-000000000001');
  perform public.cast_vote('open-night', current_setting('test.ana'), '43000000-0000-0000-0000-000000000002');
  perform public.cast_vote('open-night', current_setting('test.remy'), '43000000-0000-0000-0000-000000000003');
  perform public.cast_vote('open-night', current_setting('test.jose'), '43000000-0000-0000-0000-000000000004');

  v := public.hub_state('open-night', current_setting('test.remy'));
  if not exists (select 1 from jsonb_array_elements(v -> 'polls') x where x ->> 'kind' = 'award') then
    raise exception 'FAIL: hub did not label awards %', v;
  end if;

  v := public.public_wall('open-night') -> 'poll';
  if v ->> 'kind' <> 'award' or v -> 'winners' <> 'null'::jsonb
     or exists (select 1 from jsonb_array_elements(v -> 'options') o where o -> 'votes' <> 'null'::jsonb) then
    raise exception 'FAIL: award counts shown before reveal %', v;
  end if;
end $$;
reset role;

set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false); end $$;
do $$
begin
  perform public.reveal_award('42000000-0000-0000-0000-000000000001', 'shuffle');
  raise exception 'FAIL: non-admin revealed an award';
exception when raise_exception then
  if sqlerrm <> 'not_admin' then raise; end if;
end $$;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); end $$;
do $$
begin
  begin
    perform public.reveal_award('42000000-0000-0000-0000-000000000003', 'shuffle');
    raise exception 'FAIL: revealed an award nobody voted on';
  exception when raise_exception then
    if sqlerrm <> 'award_not_voted' then raise; end if;
  end;
  perform public.reveal_award('42000000-0000-0000-0000-000000000002', 'shuffle');
  perform public.reveal_award('42000000-0000-0000-0000-000000000001', 'shuffle');
  perform public.reveal_award('42000000-0000-0000-0000-000000000001', 'shuffle');
end $$;
reset role;

set role anon;
do $$
declare v jsonb;
begin
  v := public.public_wall('open-night') -> 'poll';
  if v -> 'winners' <> '["Tita Baby"]'::jsonb or (v -> 'options' -> 0 ->> 'votes')::int <> 2 or v ->> 'status' <> 'closed' then
    raise exception 'FAIL: award reveal %', v;
  end if;
  begin
    perform public.cast_vote('open-night', current_setting('test.ana'), '43000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: voted after the reveal';
  exception when raise_exception then
    if sqlerrm <> 'poll_closed' then raise; end if;
  end;
end $$;
reset role;

update public.events set wall_poll_id = '42000000-0000-0000-0000-000000000002'
where id = '10000000-0000-0000-0000-000000000001';
set role anon;
do $$
declare v jsonb;
begin
  v := public.public_wall('open-night') -> 'poll';
  if v -> 'winners' <> '["Lola", "Lolo"]'::jsonb then raise exception 'FAIL: tie not shown as a tie %', v; end if;
end $$;
reset role;

update public.polls set status = 'open' where id = '42000000-0000-0000-0000-000000000002';
do $$
begin
  if (select revealed_at from public.polls where id = '42000000-0000-0000-0000-000000000002') is not null then
    raise exception 'FAIL: reopening kept the reveal';
  end if;
end $$;

-- 12. Bingo: cards follow the 75-ball layout; calls can't be doubled by a double click;
--     only a real line wins; places are kept in order; the wall shows short names.
set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); end $$;
insert into public.bingo_games (id, event_id, title) values
  ('44000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Bingo night');
do $$
declare n integer; m integer;
begin
  begin
    perform public.bingo_call('44000000-0000-0000-0000-000000000001', 0);
    raise exception 'FAIL: called a number before the game started';
  exception when raise_exception then
    if sqlerrm <> 'bingo_not_live' then raise; end if;
  end;
  perform public.bingo_control('44000000-0000-0000-0000-000000000001', 'start');
  n := public.bingo_call('44000000-0000-0000-0000-000000000001', 0);
  m := public.bingo_call('44000000-0000-0000-0000-000000000001', 0);
  if n <> m or (select count(*) from public.bingo_calls) <> 1 then raise exception 'FAIL: double call'; end if;
  begin
    perform public.bingo_call('44000000-0000-0000-0000-000000000001', 5);
    raise exception 'FAIL: stale call accepted';
  exception when raise_exception then
    if sqlerrm <> 'bingo_step_changed' then raise; end if;
  end;
end $$;
reset role;
delete from public.bingo_calls;

set role anon;
do $$
declare v jsonb; c integer[]; i integer; col integer;
begin
  if public.hub_bingo('open-night', current_setting('test.nora')) is not null then
    raise exception 'FAIL: guest not checked in got a card';
  end if;
  v := public.hub_bingo('open-night', current_setting('test.remy'));
  select array_agg(x::integer order by o) into c from jsonb_array_elements_text(v -> 'card') with ordinality t(x, o);
  if array_length(c, 1) <> 25 or c[13] <> 0 then raise exception 'FAIL: card shape %', v; end if;
  for i in 1..25 loop
    col := (i - 1) % 5;
    if i <> 13 and (c[i] < col * 15 + 1 or c[i] > col * 15 + 15) then raise exception 'FAIL: number in wrong column %', c; end if;
  end loop;
  if (select count(distinct x) from unnest(c) x) <> 25 then raise exception 'FAIL: repeated number %', c; end if;
  if public.hub_bingo('open-night', current_setting('test.remy')) -> 'card' <> v -> 'card' then
    raise exception 'FAIL: card changed between looks';
  end if;
  perform public.hub_bingo('open-night', current_setting('test.jose'));
end $$;
reset role;

-- Known cards so the result doesn't depend on chance.
update public.bingo_cards set numbers = array[1,16,31,46,61, 2,17,32,47,62, 3,18,0,48,63, 4,19,33,49,64, 5,20,34,50,65]
where guest_id = '20000000-0000-0000-0000-000000000021';
update public.bingo_cards set numbers = array[6,21,35,51,66, 7,22,36,52,67, 8,23,0,53,68, 9,24,37,54,69, 10,25,38,55,70]
where guest_id = '20000000-0000-0000-0000-000000000001';
insert into public.bingo_calls (game_id, number) values
  ('44000000-0000-0000-0000-000000000001', 1), ('44000000-0000-0000-0000-000000000001', 17),
  ('44000000-0000-0000-0000-000000000001', 49);

do $$
begin
  if not public.bingo_has_line(array[1,16,31,46,61, 2,17,32,47,62, 3,18,0,48,63, 4,19,33,49,64, 5,20,34,50,65], array[31,32,33,34])
     or not public.bingo_has_line(array[1,16,31,46,61, 2,17,32,47,62, 3,18,0,48,63, 4,19,33,49,64, 5,20,34,50,65], array[61,47,19,5])
     or public.bingo_has_line(array[1,16,31,46,61, 2,17,32,47,62, 3,18,0,48,63, 4,19,33,49,64, 5,20,34,50,65], array[1,16,31,46]) then
    raise exception 'FAIL: bingo_has_line';
  end if;
end $$;

set role anon;
do $$
declare v jsonb;
begin
  begin
    perform public.claim_bingo('open-night', current_setting('test.remy'), '44000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: claimed without a line';
  exception when raise_exception then
    if sqlerrm <> 'bingo_not_yet' then raise; end if;
  end;
end $$;
reset role;
insert into public.bingo_calls (game_id, number) values ('44000000-0000-0000-0000-000000000001', 65);
insert into public.bingo_calls (game_id, number) values
  ('44000000-0000-0000-0000-000000000001', 6), ('44000000-0000-0000-0000-000000000001', 22),
  ('44000000-0000-0000-0000-000000000001', 54), ('44000000-0000-0000-0000-000000000001', 70);
set role anon;
do $$
declare v jsonb;
begin
  v := public.claim_bingo('open-night', current_setting('test.remy'), '44000000-0000-0000-0000-000000000001');
  if (v ->> 'place')::int <> 1 then raise exception 'FAIL: first claim %', v; end if;
  v := public.claim_bingo('open-night', current_setting('test.remy'), '44000000-0000-0000-0000-000000000001');
  if (v ->> 'place')::int <> 1 then raise exception 'FAIL: repeat claim %', v; end if;
  v := public.claim_bingo('open-night', current_setting('test.jose'), '44000000-0000-0000-0000-000000000001');
  if (v ->> 'place')::int <> 2 then raise exception 'FAIL: second claim %', v; end if;
  begin
    perform public.claim_bingo('open-night', current_setting('test.ana'), '44000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: claimed with no card';
  exception when raise_exception then
    if sqlerrm <> 'bingo_no_card' then raise; end if;
  end;
  v := public.hub_bingo('open-night', current_setting('test.jose'));
  if (v ->> 'my_place')::int <> 2 or v -> 'winners' <> '["Remy S.", "José P."]'::jsonb then
    raise exception 'FAIL: hub bingo winners %', v;
  end if;
end $$;
reset role;

-- 13. Teams, picker and timer.
set role authenticated;
do $$
declare v_id uuid; v jsonb;
begin
  begin
    perform public.save_team_split('10000000-0000-0000-0000-000000000001', 'Bad',
      '[["20000000-0000-0000-0000-000000000021"], ["20000000-0000-0000-0000-000000000023"]]');
    raise exception 'FAIL: team with a guest not checked in';
  exception when raise_exception then
    if sqlerrm <> 'teams_invalid' then raise; end if;
  end;
  begin
    perform public.save_team_split('10000000-0000-0000-0000-000000000001', 'Bad',
      '[["20000000-0000-0000-0000-000000000021"], ["20000000-0000-0000-0000-000000000021"]]');
    raise exception 'FAIL: guest in two teams';
  exception when raise_exception then
    if sqlerrm <> 'teams_invalid' then raise; end if;
  end;
  v_id := public.save_team_split('10000000-0000-0000-0000-000000000001', 'Games',
    '[["20000000-0000-0000-0000-000000000021", "20000000-0000-0000-0000-000000000002"], ["20000000-0000-0000-0000-000000000001"]]');
  perform set_config('test.split', v_id::text, false);

  begin
    perform public.timer_control('10000000-0000-0000-0000-000000000001', 'start', 0, 'x');
    raise exception 'FAIL: zero-second timer';
  exception when raise_exception then
    if sqlerrm <> 'timer_invalid' then raise; end if;
  end;
  perform public.timer_control('10000000-0000-0000-0000-000000000001', 'start', 300, 'Dinner');
  perform public.timer_control('10000000-0000-0000-0000-000000000001', 'pause');
  v := public.wall_timer('10000000-0000-0000-0000-000000000001');
  if (v ->> 'running')::boolean or (v ->> 'seconds_left')::numeric not between 295 and 300 then
    raise exception 'FAIL: paused timer %', v;
  end if;
  perform public.timer_control('10000000-0000-0000-0000-000000000001', 'resume');
  v := public.wall_timer('10000000-0000-0000-0000-000000000001');
  if not (v ->> 'running')::boolean or v ->> 'label' <> 'Dinner' then raise exception 'FAIL: resumed timer %', v; end if;

  v := public.pick_guest('10000000-0000-0000-0000-000000000001', 'Karaoke', true);
  if v ->> 'full_name' is null then raise exception 'FAIL: pick %', v; end if;
end $$;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false); end $$;
do $$
begin
  perform public.pick_guest('10000000-0000-0000-0000-000000000001', null, false);
  raise exception 'FAIL: non-admin picked';
exception when raise_exception then
  if sqlerrm <> 'not_admin' then raise; end if;
end $$;
reset role;

-- Excluding earlier picks: every checked-in guest gets picked once, then the pool is empty.
set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); end $$;
do $$
declare v_checked integer; i integer;
begin
  select count(*) into v_checked from public.check_ins where event_id = '10000000-0000-0000-0000-000000000001';
  for i in 2..v_checked loop
    perform public.pick_guest('10000000-0000-0000-0000-000000000001', null, true);
  end loop;
  if (select count(distinct guest_id) from public.picks) <> v_checked then raise exception 'FAIL: picked someone twice'; end if;
  begin
    perform public.pick_guest('10000000-0000-0000-0000-000000000001', null, true);
    raise exception 'FAIL: picked from an empty pool';
  exception when raise_exception then
    if sqlerrm <> 'pool_empty' then raise; end if;
  end;
end $$;
reset role;

-- 14. Seating: names create tables once (any case); clearing works; other events' guests untouched.
set role authenticated;
do $$
begin
  perform public.assign_tables('10000000-0000-0000-0000-000000000001', '[
    {"guest_id": "20000000-0000-0000-0000-000000000021", "table": "Table 1"},
    {"guest_id": "20000000-0000-0000-0000-000000000001", "table": " table 1 "},
    {"guest_id": "20000000-0000-0000-0000-000000000002", "table": "VIP"},
    {"guest_id": "20000000-0000-0000-0000-000000000022", "table": "VIP"}]');
  if (select count(*) from public.seat_tables where event_id = '10000000-0000-0000-0000-000000000001') <> 2 then
    raise exception 'FAIL: duplicate tables created';
  end if;
  if (select table_id from public.guests where id = '20000000-0000-0000-0000-000000000022') is not null then
    raise exception 'FAIL: assigned a guest of another event';
  end if;
  perform public.assign_tables('10000000-0000-0000-0000-000000000001',
    '[{"guest_id": "20000000-0000-0000-0000-000000000002", "table": null}]');
  if (select table_id from public.guests where id = '20000000-0000-0000-0000-000000000002') is not null then
    raise exception 'FAIL: table not cleared';
  end if;
end $$;
reset role;

-- 15. Photos: only checked-in guests while photos are open; storage accepts only requested,
--     unconfirmed paths; rate and count limits; only approved photos reach the wall.
set role anon;
do $$
begin
  perform public.request_photo_upload('open-night', current_setting('test.remy'), null, 'jpg');
  raise exception 'FAIL: photo while photos are off';
exception when raise_exception then
  if sqlerrm <> 'photos_closed' then raise; end if;
end $$;
reset role;
update public.events set photos_status = 'open' where id = '10000000-0000-0000-0000-000000000001';
set role anon;
do $$
declare v jsonb;
begin
  begin
    perform public.request_photo_upload('open-night', current_setting('test.nora'), null, 'jpg');
    raise exception 'FAIL: photo from a guest not checked in';
  exception when raise_exception then
    if sqlerrm <> 'not_checked_in' then raise; end if;
  end;
  begin
    perform public.request_photo_upload('open-night', current_setting('test.remy'), null, 'gif');
    raise exception 'FAIL: odd file type accepted';
  exception when raise_exception then
    if sqlerrm <> 'photo_invalid' then raise; end if;
  end;
  v := public.request_photo_upload('open-night', current_setting('test.remy'), 'Cake!', 'jpg');
  perform set_config('test.photo', v ->> 'id', false);
  perform set_config('test.photo_path', v ->> 'path', false);
  if not public.photo_upload_allowed(v ->> 'path') or public.photo_upload_allowed('10000000-0000-0000-0000-000000000001/other.jpg') then
    raise exception 'FAIL: upload permission';
  end if;
  begin
    perform public.confirm_photo('open-night', current_setting('test.remy'), (v ->> 'id')::uuid);
    raise exception 'FAIL: confirmed a photo that was never uploaded';
  exception when raise_exception then
    if sqlerrm <> 'photo_not_uploaded' then raise; end if;
  end;
  begin
    perform public.request_photo_upload('open-night', current_setting('test.remy'), null, 'jpg');
    raise exception 'FAIL: second photo within 10 seconds';
  exception when raise_exception then
    if sqlerrm <> 'photo_too_soon' then raise; end if;
  end;
end $$;
reset role;
insert into storage.objects (bucket_id, name) values ('event-photos', current_setting('test.photo_path'));
set role anon;
do $$
begin
  perform public.confirm_photo('open-night', current_setting('test.remy'), current_setting('test.photo')::uuid);
  if public.photo_upload_allowed(current_setting('test.photo_path')) then
    raise exception 'FAIL: confirmed path can be uploaded again';
  end if;
  begin
    perform public.confirm_photo('open-night', current_setting('test.jose'), current_setting('test.photo')::uuid);
    raise exception 'FAIL: confirmed another guest''s photo';
  exception when raise_exception then
    if sqlerrm <> 'photo_not_uploaded' then raise; end if;
  end;
end $$;
reset role;
do $$
begin
  if jsonb_array_length(public.wall_photos('10000000-0000-0000-0000-000000000001')) <> 0 then
    raise exception 'FAIL: unapproved photo on the wall';
  end if;
end $$;
update public.photos set status = 'approved', reviewed_at = now(), created_at = now() - interval '1 hour'
where id = current_setting('test.photo')::uuid;
insert into public.photos (event_id, guest_id, storage_path, created_at)
select '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000021', 'old/' || n, now() - interval '1 hour'
from generate_series(1, 9) n;
set role anon;
do $$
begin
  perform public.request_photo_upload('open-night', current_setting('test.remy'), null, 'jpg');
  raise exception 'FAIL: photo past the limit';
exception when raise_exception then
  if sqlerrm <> 'photo_limit' then raise; end if;
end $$;
reset role;

-- 16. Survey and certificates (still available once the event is closed).
insert into public.survey_questions (id, event_id, kind, prompt, sort_order) values
  ('45000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'rating', 'How was the food?', 0),
  ('45000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'text', 'Anything else?', 1),
  ('45000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000003', 'rating', 'Other event', 0);
set role anon;
do $$
begin
  perform public.submit_survey('open-night', current_setting('test.remy'), '[]');
  raise exception 'FAIL: survey answered while off';
exception when raise_exception then
  if sqlerrm <> 'survey_closed' then raise; end if;
end $$;
reset role;
update public.events set survey_status = 'open', status = 'closed', certificates_enabled = true
where id = '10000000-0000-0000-0000-000000000001';
set role anon;
do $$
declare v jsonb;
begin
  begin
    perform public.submit_survey('open-night', current_setting('test.remy'),
      '[{"question_id": "45000000-0000-0000-0000-000000000003", "rating": 5}]');
    raise exception 'FAIL: answered another event''s question';
  exception when raise_exception then
    if sqlerrm <> 'survey_invalid' then raise; end if;
  end;
  begin
    perform public.submit_survey('open-night', current_setting('test.remy'),
      '[{"question_id": "45000000-0000-0000-0000-000000000001", "rating": 9}]');
    raise exception 'FAIL: rating out of range';
  exception when raise_exception then
    if sqlerrm <> 'survey_invalid' then raise; end if;
  end;
  begin
    perform public.submit_survey('open-night', current_setting('test.nora'), '[]');
    raise exception 'FAIL: survey from a guest not checked in';
  exception when raise_exception then
    if sqlerrm <> 'not_checked_in' then raise; end if;
  end;
  perform public.submit_survey('open-night', current_setting('test.remy'),
    '[{"question_id": "45000000-0000-0000-0000-000000000001", "rating": 4},
      {"question_id": "45000000-0000-0000-0000-000000000002", "comment": "  Lovely  "}]');
  perform public.submit_survey('open-night', current_setting('test.remy'),
    '[{"question_id": "45000000-0000-0000-0000-000000000001", "rating": 5}]');
  perform public.submit_survey('open-night', current_setting('test.jose'),
    '[{"question_id": "45000000-0000-0000-0000-000000000001", "rating": 2}]');

  v := public.hub_extras('open-night', current_setting('test.remy'));
  if v -> 'survey' -> 'questions' -> 0 ->> 'my_rating' <> '5' or v -> 'survey' -> 'questions' -> 1 ->> 'my_comment' <> 'Lovely'
     or v -> 'certificate' ->> 'full_name' <> 'Remy Santos' or v ->> 'table' <> 'Table 1'
     or v -> 'team' <> 'null'::jsonb or v -> 'photos' ->> 'status' <> 'off' then
    raise exception 'FAIL: hub extras after close %', v;
  end if;
  if public.hub_extras('open-night', current_setting('test.nora')) is not null then
    raise exception 'FAIL: hub extras for a guest not checked in';
  end if;
end $$;
reset role;

set role authenticated;
do $$
declare v jsonb;
begin
  v := public.admin_survey_results('10000000-0000-0000-0000-000000000001');
  if (v -> 0 ->> 'average')::numeric <> 3.5 or v -> 0 -> 'counts' <> '[0, 1, 0, 0, 1]'::jsonb
     or v -> 1 -> 'comments' <> '["Lovely"]'::jsonb then
    raise exception 'FAIL: survey results %', v;
  end if;
  if v::text ilike '%Remy%' then raise exception 'FAIL: survey results show names'; end if;
end $$;
reset role;
update public.events set status = 'open', certificates_enabled = false where id = '10000000-0000-0000-0000-000000000001';

-- 17. Wall modes and the guest's extras while the event is open.
update public.events set wall_mode = 'teams', wall_split_id = current_setting('test.split')::uuid
where id = '10000000-0000-0000-0000-000000000001';
set role anon;
do $$
declare v jsonb;
begin
  v := public.public_wall('open-night');
  if v ->> 'mode' <> 'teams' or v -> 'extra' -> 'teams' <> '[["Ana C.", "Remy S."], ["José P."]]'::jsonb then
    raise exception 'FAIL: wall teams %', v;
  end if;
  v := public.hub_extras('open-night', current_setting('test.remy'));
  if (v -> 'team' ->> 'team')::int <> 1 or v -> 'team' -> 'teammates' <> '["Ana C."]'::jsonb
     or v -> 'certificate' <> 'null'::jsonb or v -> 'photos' -> 'mine' -> 0 ->> 'status' <> 'approved' then
    raise exception 'FAIL: hub extras %', v;
  end if;
end $$;
reset role;
update public.events set wall_mode = 'bingo' where id = '10000000-0000-0000-0000-000000000001';
set role anon;
do $$
declare v jsonb;
begin
  v := public.public_wall('open-night');
  if v ->> 'mode' <> 'bingo' or v -> 'extra' -> 'winners' <> '["Remy S.", "José P."]'::jsonb
     or jsonb_array_length(v -> 'extra' -> 'called') <> 8 then
    raise exception 'FAIL: wall bingo %', v;
  end if;
end $$;
reset role;
update public.events set wall_mode = 'photos' where id = '10000000-0000-0000-0000-000000000001';
set role anon;
do $$
declare v jsonb;
begin
  v := public.public_wall('open-night');
  if v ->> 'mode' <> 'photos' or jsonb_array_length(v -> 'extra') <> 1 or v -> 'extra' -> 0 ->> 'caption' <> 'Cake!' then
    raise exception 'FAIL: wall photos %', v;
  end if;
end $$;
reset role;
update public.events set wall_mode = 'pick' where id = '10000000-0000-0000-0000-000000000001';
set role anon;
do $$
declare v jsonb;
begin
  v := public.public_wall('open-night');
  if v ->> 'mode' <> 'pick' or v -> 'extra' ->> 'full_name' is null then raise exception 'FAIL: wall pick %', v; end if;
end $$;
reset role;
-- A finished bingo game leaves the wall after an hour; the wall falls back to arrivals.
update public.bingo_games set status = 'finished', finished_at = now() - interval '2 hours';
update public.events set wall_mode = 'bingo' where id = '10000000-0000-0000-0000-000000000001';
set role anon;
do $$
begin
  if public.public_wall('open-night') ->> 'mode' <> 'welcome' then raise exception 'FAIL: stale bingo on the wall'; end if;
  begin
    perform public.claim_bingo('open-night', current_setting('test.remy'), '44000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: claimed after the game finished';
  exception when raise_exception then
    if sqlerrm <> 'bingo_not_live' then raise; end if;
  end;
end $$;
reset role;

-- 18. A prize only the quiz's top players can win (ties at the cut-off are in).
update public.events set exclude_previous_winners = false where id = '10000000-0000-0000-0000-000000000001';
insert into public.prizes (id, event_id, name, quantity, quiz_id, quiz_top) values
  ('30000000-0000-0000-0000-000000000077', '10000000-0000-0000-0000-000000000001', 'Quiz champs', 20,
   current_setting('test.quiz')::uuid, 1);
set role authenticated;
do $$
declare i integer;
begin
  for i in 1..12 loop
    perform public.draw_winner('30000000-0000-0000-0000-000000000077', 'x');
  end loop;
  if exists (
    select 1 from public.draws
    where prize_id = '30000000-0000-0000-0000-000000000077'
      and guest_id not in ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000021')
  ) then
    raise exception 'FAIL: quiz prize went to someone outside the top';
  end if;
  if (select count(distinct guest_id) from public.draws where prize_id = '30000000-0000-0000-0000-000000000077') <> 2 then
    raise exception 'FAIL: tied top players not both in the pool';
  end if;
  if (select count(*) from unnest(public.admin_quiz_top(current_setting('test.quiz')::uuid, 1))) <> 2 then
    raise exception 'FAIL: admin_quiz_top';
  end if;
end $$;
reset role;
delete from public.draws where prize_id = '30000000-0000-0000-0000-000000000077';
update public.events set exclude_previous_winners = true where id = '10000000-0000-0000-0000-000000000001';

do $$
begin
  if not exists (select 1 from realtime.sent where event = 'bingo')
     or not exists (select 1 from realtime.sent where event = 'teams')
     or not exists (select 1 from realtime.sent where event = 'pick')
     or not exists (select 1 from realtime.sent where event = 'timer')
     or not exists (select 1 from realtime.sent where event = 'photos') then
    raise exception 'FAIL: a new feature did not ping the wall';
  end if;
end $$;

-- 19. The chosen award animation reaches the wall; closing an event opens a survey that has
--     questions and is still off, but leaves one the host closed alone.
update public.events set status = 'open', wall_mode = 'poll', wall_poll_id = '42000000-0000-0000-0000-000000000003'
where id = '10000000-0000-0000-0000-000000000001';
update public.polls set status = 'open' where id = '42000000-0000-0000-0000-000000000003';
insert into public.poll_options (id, poll_id, label, sort_order) values
  ('43000000-0000-0000-0000-000000000005', '42000000-0000-0000-0000-000000000003', 'Cousin Ed', 0);
insert into public.poll_votes (poll_id, option_id, guest_id, event_id) values
  ('42000000-0000-0000-0000-000000000003', '43000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000021', '10000000-0000-0000-0000-000000000001');
set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); end $$;
do $$
begin
  begin
    perform public.reveal_award('42000000-0000-0000-0000-000000000003', repeat('x', 41));
    raise exception 'FAIL: overlong animation accepted';
  exception when raise_exception then
    if sqlerrm <> 'animation_invalid' then raise; end if;
  end;
  perform public.reveal_award('42000000-0000-0000-0000-000000000003', 'slot');
end $$;
reset role;
set role anon;
do $$
declare v jsonb;
begin
  v := public.public_wall('open-night') -> 'poll';
  if v ->> 'reveal_animation' <> 'slot' or v -> 'winners' <> '["Cousin Ed"]'::jsonb then
    raise exception 'FAIL: chosen award animation %', v;
  end if;
end $$;
reset role;

update public.events set survey_status = 'off' where id = '10000000-0000-0000-0000-000000000001';
update public.events set status = 'closed' where id = '10000000-0000-0000-0000-000000000001';
do $$
begin
  if (select survey_status from public.events where id = '10000000-0000-0000-0000-000000000001') <> 'open' then
    raise exception 'FAIL: closing the event did not open the survey';
  end if;
end $$;
update public.events set status = 'open', survey_status = 'closed' where id = '10000000-0000-0000-0000-000000000001';
update public.events set status = 'closed' where id = '10000000-0000-0000-0000-000000000001';
do $$
begin
  if (select survey_status from public.events where id = '10000000-0000-0000-0000-000000000001') <> 'closed' then
    raise exception 'FAIL: closing the event reopened a survey the host had closed';
  end if;
end $$;
update public.events set status = 'open' where id = '10000000-0000-0000-0000-000000000001';

-- 20. Raffle on the main screen: the host puts a prize on screen; switching and drawing
--     ping the screens; the public wall says only that the raffle is on, never who won;
--     a prize from another event can't go on this event's screen.
insert into public.prizes (id, event_id, name, quantity) values
  ('30000000-0000-0000-0000-000000000088', '10000000-0000-0000-0000-000000000001', 'Screen prize', 1),
  ('30000000-0000-0000-0000-000000000087', '10000000-0000-0000-0000-000000000003', 'Other event prize', 1);
delete from realtime.sent;
set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); end $$;
update public.events set wall_mode = 'raffle', wall_prize_id = '30000000-0000-0000-0000-000000000088'
where id = '10000000-0000-0000-0000-000000000001';
reset role;
do $$
begin
  if not exists (select 1 from realtime.sent where topic = 'wall:open-night' and event = 'wall_mode') then
    raise exception 'FAIL: putting the raffle on screen did not ping';
  end if;
  delete from realtime.sent;
end $$;
set role authenticated;
do $$
declare v jsonb;
begin
  v := public.draw_winner('30000000-0000-0000-0000-000000000088', 'wheel');
  perform set_config('test.screen_winner', v ->> 'full_name', false);
end $$;
reset role;
do $$
begin
  if not exists (select 1 from realtime.sent where topic = 'wall:open-night' and event = 'raffle') then
    raise exception 'FAIL: a draw did not ping the main screen';
  end if;
end $$;
set role authenticated;
do $$
begin
  begin
    update public.events set wall_prize_id = '30000000-0000-0000-0000-000000000087'
    where id = '10000000-0000-0000-0000-000000000001';
    raise exception 'FAIL: another event''s prize went on screen';
  exception when foreign_key_violation then null;
  end;
end $$;
reset role;
do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
set role anon;
do $$
declare v jsonb;
begin
  v := public.public_wall('open-night');
  if v ->> 'mode' <> 'raffle' then raise exception 'FAIL: wall not in raffle mode %', v; end if;
  if v::text ilike '%' || current_setting('test.screen_winner') || '%' then
    raise exception 'FAIL: the public wall named the raffle winner';
  end if;
end $$;
reset role;
delete from public.draws where prize_id = '30000000-0000-0000-0000-000000000088';
update public.events set wall_mode = 'welcome', wall_prize_id = null where id = '10000000-0000-0000-0000-000000000001';

-- 21. Stepping back through a quiz: back shows the earlier question's results and never
--     reopens it; next over played questions shows results without restarting the clock;
--     back is refused while a question is open, on the first question, and for guests.
update public.quizzes set status = 'finished', current_index = null, reached_index = null, phase = null,
  question_started_at = null, finished_at = now()
where event_id = '10000000-0000-0000-0000-000000000001' and status = 'live';
insert into public.quizzes (id, event_id, title) values
  ('46000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Back and forth');
insert into public.quiz_questions (id, quiz_id, position, prompt, choices, correct_index, seconds) values
  ('47000000-0000-0000-0000-000000000001', '46000000-0000-0000-0000-000000000001', 0, 'One?', '{a,b}', 0, 30),
  ('47000000-0000-0000-0000-000000000002', '46000000-0000-0000-0000-000000000001', 1, 'Two?', '{a,b}', 1, 30),
  ('47000000-0000-0000-0000-000000000003', '46000000-0000-0000-0000-000000000001', 2, 'Three?', '{a,b}', 0, 30);
do $$
begin
  perform set_config('test.ana', ticket_token, false) from public.guests where id = '20000000-0000-0000-0000-000000000002';
end $$;
set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); end $$;
select public.quiz_control('46000000-0000-0000-0000-000000000001', 'start', null);
reset role;
do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
set role anon;
select public.answer_quiz('open-night', current_setting('test.remy'), '47000000-0000-0000-0000-000000000001', 0);
do $$
begin
  perform public.quiz_back('46000000-0000-0000-0000-000000000001', 0);
  raise exception 'FAIL: a guest stepped the quiz back';
exception when insufficient_privilege then null;
end $$;
reset role;
set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); end $$;
do $$
declare
  v_started timestamptz;
  v_answers text;
begin
  begin
    perform public.quiz_back('46000000-0000-0000-0000-000000000001', 0);
    raise exception 'FAIL: went back while the question was open';
  exception when raise_exception then
    if sqlerrm <> 'quiz_question_open' then raise; end if;
  end;
  perform public.quiz_control('46000000-0000-0000-0000-000000000001', 'reveal', 0);
  begin
    perform public.quiz_back('46000000-0000-0000-0000-000000000001', 0);
    raise exception 'FAIL: went back from the first question';
  exception when raise_exception then
    if sqlerrm <> 'quiz_no_previous' then raise; end if;
  end;
  perform public.quiz_control('46000000-0000-0000-0000-000000000001', 'next', 0);
  perform public.quiz_control('46000000-0000-0000-0000-000000000001', 'reveal', 1);
  select string_agg(guest_id || ':' || choice_index || ':' || elapsed_ms, ',') into v_answers
  from public.quiz_answers where quiz_id = '46000000-0000-0000-0000-000000000001';
  perform set_config('test.answers', v_answers, false);

  perform public.quiz_back('46000000-0000-0000-0000-000000000001', 1);
  perform public.quiz_back('46000000-0000-0000-0000-000000000001', 1);
  if (select current_index || phase from public.quizzes where id = '46000000-0000-0000-0000-000000000001') <> '0reveal' then
    raise exception 'FAIL: back did not land on the first question''s results';
  end if;
  select question_started_at into v_started from public.quizzes where id = '46000000-0000-0000-0000-000000000001';
  perform set_config('test.started', v_started::text, false);
end $$;
reset role;
do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
set role anon;
do $$
begin
  perform public.answer_quiz('open-night', current_setting('test.ana'), '47000000-0000-0000-0000-000000000001', 0);
  raise exception 'FAIL: going back reopened answering';
exception when raise_exception then
  if sqlerrm <> 'quiz_question_closed' then raise; end if;
end $$;
reset role;
set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); end $$;
do $$
declare v_answers text;
begin
  perform public.quiz_control('46000000-0000-0000-0000-000000000001', 'next', 0);
  if (select current_index || phase from public.quizzes where id = '46000000-0000-0000-0000-000000000001') <> '1reveal'
     or (select question_started_at::text from public.quizzes where id = '46000000-0000-0000-0000-000000000001')
        <> current_setting('test.started') then
    raise exception 'FAIL: next over a played question reopened it or restarted its clock';
  end if;
  select string_agg(guest_id || ':' || choice_index || ':' || elapsed_ms, ',') into v_answers
  from public.quiz_answers where quiz_id = '46000000-0000-0000-0000-000000000001';
  if v_answers is distinct from current_setting('test.answers') then
    raise exception 'FAIL: stepping back and forth changed the answers';
  end if;
  perform public.quiz_control('46000000-0000-0000-0000-000000000001', 'next', 1);
  if (select current_index || phase from public.quizzes where id = '46000000-0000-0000-0000-000000000001') <> '2question' then
    raise exception 'FAIL: next did not open the unplayed question';
  end if;
  begin
    perform public.quiz_back('46000000-0000-0000-0000-000000000001', 2);
    raise exception 'FAIL: went back while the new question was open';
  exception when raise_exception then
    if sqlerrm <> 'quiz_question_open' then raise; end if;
  end;
  perform public.quiz_control('46000000-0000-0000-0000-000000000001', 'finish', null);
end $$;
reset role;

-- 22. A prize keeps its draw length, within the limits the admin offers.
set role authenticated;
do $$
declare v_id uuid;
begin
  insert into public.prizes (event_id, name, quantity) values ('10000000-0000-0000-0000-000000000001', 'Timed', 1)
  returning id into v_id;
  if (select draw_seconds from public.prizes where id = v_id) <> 12 then
    raise exception 'FAIL: usual draw length';
  end if;
  update public.prizes set draw_seconds = 60 where id = v_id;
  if (select draw_seconds from public.prizes where id = v_id) <> 60 then
    raise exception 'FAIL: draw length not saved';
  end if;
  begin
    update public.prizes set draw_seconds = 61 where id = v_id;
    raise exception 'FAIL: overlong draw accepted';
  exception when check_violation then null;
  end;
  delete from public.prizes where id = v_id;
end $$;
reset role;

-- 23. Trivia: the first press gets the floor, a miss gives nothing away and shuts that guest
--     out of the question, and only the host moves things along.
insert into public.events (id, slug, name, status) values
  ('10000000-0000-0000-0000-0000000000f0', 'trivia-night', 'Trivia night', 'open');
insert into public.guests (id, event_id, full_name, source, ticket_token)
select ('2f000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid,
  '10000000-0000-0000-0000-0000000000f0', 'Player Number' || n, 'imported', 'trivia-ticket-' || n
from generate_series(1, 12) n;
-- Guest 12 stays outside.
insert into public.check_ins (guest_id, event_id, method)
select id, event_id, 'staff' from public.guests
where event_id = '10000000-0000-0000-0000-0000000000f0' and ticket_token <> 'trivia-ticket-12';

do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
set role anon;
do $$
begin
  begin
    perform 1 from public.trivia_questions;
    raise exception 'FAIL: anon read trivia questions';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.wall_trivia(gen_random_uuid());
    raise exception 'FAIL: anon can call wall_trivia';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.trivia_control(gen_random_uuid(), 'start');
    raise exception 'FAIL: anon can call trivia_control';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false); end $$;
do $$
begin
  perform public.save_trivia('10000000-0000-0000-0000-0000000000f0', null, 'X', 'host', '[{"prompt":"Q","answer":"A"}]');
  raise exception 'FAIL: non-admin saved a trivia';
exception when raise_exception then
  if sqlerrm <> 'not_admin' then raise; end if;
end $$;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); end $$;
do $$
declare
  v_event uuid := '10000000-0000-0000-0000-0000000000f0';
  v_id uuid;
  v_bad text;
begin
  foreach v_bad in array array[
    'phone|[{"prompt":"Q","choices":["only one"],"correct":0}]',
    'phone|[{"prompt":"Q","choices":["a","b"],"correct":2}]',
    'phone|[{"prompt":"Q","answer":"a"}]',
    'host|[{"prompt":"Q","answer":"  "}]',
    'host|[{"prompt":"","answer":"a"}]',
    'host|[]',
    'shout|[{"prompt":"Q","answer":"a"}]'
  ] loop
    begin
      perform public.save_trivia(v_event, null, 'Bad', split_part(v_bad, '|', 1), split_part(v_bad, '|', 2)::jsonb);
      raise exception 'FAIL: saved a bad trivia %', v_bad;
    exception when raise_exception then
      if sqlerrm <> 'trivia_invalid' then raise; end if;
    end;
  end loop;

  v_id := public.save_trivia(v_event, null, 'By phone', 'phone',
    '[{"prompt":"Where was she born?","choices":["Cebuville","Davaotown"],"correct":1},
      {"prompt":"Second?","choices":["Aaa","Bbb","Ccc"],"correct":0}]');
  perform set_config('test.trivia', v_id::text, false);
  perform set_config('test.t1', (select id::text from public.trivia_questions where trivia_id = v_id and position = 0), false);
  perform set_config('test.t2', (select id::text from public.trivia_questions where trivia_id = v_id and position = 1), false);
  v_id := public.save_trivia(v_event, null, 'Out loud', 'host', '[{"prompt":"Her first job?","answer":"Schoolteacher"}]');
  perform set_config('test.trivia2', v_id::text, false);

  perform public.trivia_control(current_setting('test.trivia')::uuid, 'start');
  begin
    perform public.trivia_control(v_id, 'start');
    raise exception 'FAIL: two trivias live at once';
  exception when raise_exception then
    if sqlerrm <> 'trivia_already_live' then raise; end if;
  end;
  begin
    perform public.save_trivia(v_event, current_setting('test.trivia')::uuid, 'Edited', 'host', '[{"prompt":"Q","answer":"A"}]');
    raise exception 'FAIL: edited a running trivia';
  exception when raise_exception then
    if sqlerrm <> 'trivia_not_draft' then raise; end if;
  end;
  update public.events set wall_mode = 'trivia', wall_trivia_id = current_setting('test.trivia')::uuid where id = v_event;
end $$;
reset role;

-- Before the question opens nobody sees it, and the button does nothing.
do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
set role anon;
do $$
declare v_all text;
begin
  v_all := public.hub_trivia('trivia-night', 'trivia-ticket-1')::text || public.public_wall('trivia-night')::text;
  if v_all like '%born%' then raise exception 'FAIL: question out before it opened %', v_all; end if;
  if public.buzz_trivia('trivia-night', 'trivia-ticket-1', current_setting('test.t1')::uuid) then
    raise exception 'FAIL: pressed before the question opened';
  end if;
end $$;
reset role;

set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); end $$;
do $$
declare v_step integer;
begin
  select step into v_step from public.trivias where id = current_setting('test.trivia')::uuid;
  perform public.trivia_control(current_setting('test.trivia')::uuid, 'open', v_step);
  begin
    perform public.trivia_control(current_setting('test.trivia')::uuid, 'open', v_step);
    raise exception 'FAIL: a second tap was applied';
  exception when raise_exception then
    if sqlerrm <> 'trivia_step_changed' then raise; end if;
  end;
end $$;
reset role;

do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
delete from realtime.sent;
set role anon;
do $$
declare
  v_q uuid := current_setting('test.t1')::uuid;
  v jsonb;
begin
  v := public.hub_trivia('trivia-night', 'trivia-ticket-1');
  if v ->> 'phase' <> 'open' or v -> 'choices' <> 'null' or v -> 'answer' <> 'null' then
    raise exception 'FAIL: open question on a phone %', v;
  end if;
  if not public.buzz_trivia('trivia-night', 'trivia-ticket-1', v_q) then raise exception 'FAIL: first press lost'; end if;
  if public.buzz_trivia('trivia-night', 'trivia-ticket-2', v_q) then raise exception 'FAIL: second press won too'; end if;
  if not public.buzz_trivia('trivia-night', 'trivia-ticket-1', v_q) then
    raise exception 'FAIL: the winner''s repeated press was refused';
  end if;
  v := public.hub_trivia('trivia-night', 'trivia-ticket-1');
  if not (v ->> 'mine')::boolean or jsonb_array_length(v -> 'choices') <> 2 then
    raise exception 'FAIL: the winner can''t answer %', v;
  end if;
  v := public.hub_trivia('trivia-night', 'trivia-ticket-2');
  if (v ->> 'mine')::boolean or v -> 'choices' <> 'null' or v ->> 'holder' <> 'Player N.' then
    raise exception 'FAIL: what the others see %', v;
  end if;
  begin
    perform public.answer_trivia('trivia-night', 'trivia-ticket-2', v_q, 1);
    raise exception 'FAIL: answered out of turn';
  exception when raise_exception then
    if sqlerrm <> 'trivia_turn_over' then raise; end if;
  end;
  begin
    perform public.answer_trivia('trivia-night', 'trivia-ticket-1', v_q, 7);
    raise exception 'FAIL: answered with a choice that isn''t there';
  exception when raise_exception then
    if sqlerrm <> 'quiz_choice_invalid' then raise; end if;
  end;
  perform public.answer_trivia('trivia-night', 'trivia-ticket-1', v_q, 0);

  -- A miss: everyone learns it was wrong, nobody learns what is right.
  v := public.public_wall('trivia-night') -> 'trivia';
  if v ->> 'phase' <> 'closed' or v ->> 'verdict' <> 'false' or v ->> 'said' <> 'Cebuville'
     or v -> 'answer' <> 'null' or v ? 'correct_index' then
    raise exception 'FAIL: wall after a miss %', v;
  end if;
  v := public.hub_trivia('trivia-night', 'trivia-ticket-2');
  if v::text like '%Davaotown%' or v ->> 'verdict' <> 'false' then
    raise exception 'FAIL: phone after a miss %', v;
  end if;
  begin
    perform public.buzz_trivia('trivia-night', 'trivia-ticket-12', v_q);
    raise exception 'FAIL: pressed without checking in';
  exception when raise_exception then
    if sqlerrm <> 'not_checked_in' then raise; end if;
  end;
end $$;
reset role;

do $$ begin
  if not exists (select 1 from realtime.sent where topic = 'wall:trivia-night' and event = 'trivia') then
    raise exception 'FAIL: a press did not reach the main screen';
  end if;
end $$;

-- Opened again for the others; the host then changes a verdict and moves on.
set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); end $$;
do $$
begin
  perform public.trivia_control(id, 'open', step) from public.trivias where id = current_setting('test.trivia')::uuid;
end $$;
reset role;
do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
set role anon;
do $$
declare v_q uuid := current_setting('test.t1')::uuid;
begin
  if not (public.hub_trivia('trivia-night', 'trivia-ticket-1') ->> 'missed')::boolean then
    raise exception 'FAIL: a guest who missed isn''t told so';
  end if;
  begin
    perform public.buzz_trivia('trivia-night', 'trivia-ticket-1', v_q);
    raise exception 'FAIL: a guest who missed tried again';
  exception when raise_exception then
    if sqlerrm <> 'trivia_already_tried' then raise; end if;
  end;
  if not public.buzz_trivia('trivia-night', 'trivia-ticket-3', v_q) then raise exception 'FAIL: press after reopening'; end if;
end $$;
reset role;
set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); end $$;
do $$
declare
  v_id uuid := current_setting('test.trivia')::uuid;
  v jsonb;
begin
  begin
    perform public.trivia_control(id, 'next', step) from public.trivias where id = v_id;
    raise exception 'FAIL: moved on while a guest was answering';
  exception when raise_exception then
    if sqlerrm <> 'trivia_mark_first' then raise; end if;
  end;
  v := public.admin_trivia_state(v_id);
  if v -> 'floor' ->> 'name' <> 'Player Number3' or v -> 'missed' <> '["Player Number1"]' or (v ->> 'players')::integer <> 11 then
    raise exception 'FAIL: host state %', v;
  end if;
  -- The guest said it out loud instead, and the host first taps the wrong button.
  perform public.trivia_control(id, 'incorrect', step) from public.trivias where id = v_id;
  perform public.trivia_control(id, 'correct', step) from public.trivias where id = v_id;
  v := public.public_wall('trivia-night') -> 'trivia';
  if v ->> 'phase' <> 'reveal' or v ->> 'verdict' <> 'true' or v ->> 'answer' <> 'Davaotown' then
    raise exception 'FAIL: wall after a right answer %', v;
  end if;
  begin
    perform public.trivia_control(id, 'open', step) from public.trivias where id = v_id;
    raise exception 'FAIL: opened again after the answer was out';
  exception when raise_exception then
    if sqlerrm <> 'trivia_step_changed' then raise; end if;
  end;
  perform public.trivia_control(id, 'next', step) from public.trivias where id = v_id;
  -- Nobody presses: the host shows the answer, which belongs to nobody.
  perform public.trivia_control(id, 'reveal', step) from public.trivias where id = v_id;
  v := public.public_wall('trivia-night') -> 'trivia';
  if v ->> 'answer' <> 'Aaa' or v -> 'holder' <> 'null' or v -> 'verdict' <> 'null' then
    raise exception 'FAIL: answer without a guest %', v;
  end if;
  begin
    perform public.trivia_control(id, 'correct', step) from public.trivias where id = v_id;
    raise exception 'FAIL: marked an answer nobody gave';
  exception when raise_exception then
    if sqlerrm <> 'trivia_nobody_answering' then raise; end if;
  end;
  begin
    perform public.trivia_control(id, 'next', step) from public.trivias where id = v_id;
    raise exception 'FAIL: went past the last question';
  exception when raise_exception then
    if sqlerrm <> 'trivia_no_more_questions' then raise; end if;
  end;
  perform public.trivia_control(v_id, 'finish');
  v := public.public_wall('trivia-night') -> 'trivia';
  if v -> 'board' <> '[{"name":"Player N.","correct":1,"rank":1}]' then raise exception 'FAIL: final board %', v; end if;

  -- The guest with the floor is deleted: the host can still open the question to the rest.
  v_id := current_setting('test.trivia2')::uuid;
  perform public.trivia_control(v_id, 'start');
  perform public.trivia_control(id, 'open', step) from public.trivias where id = v_id;
  if not public.buzz_trivia('trivia-night', 'trivia-ticket-11', (select id from public.trivia_questions where trivia_id = v_id)) then
    raise exception 'FAIL: press on the second trivia';
  end if;
  delete from public.guests where ticket_token = 'trivia-ticket-11';
  if public.admin_trivia_state(v_id) -> 'floor' <> 'null' then raise exception 'FAIL: floor held by a deleted guest'; end if;
  perform public.trivia_control(id, 'open', step) from public.trivias where id = v_id;
end $$;
reset role;
-- 'Out loud' stays open for the simultaneous presses in the test script.

-- One guest per phone, one entry per name; the host may check in any number of guests.
insert into public.events (id, slug, name, status) values
  ('10000000-0000-0000-0000-000000000021', 'one-each', 'One each', 'open'),
  ('10000000-0000-0000-0000-000000000022', 'next-party', 'Next party', 'open');
insert into public.guests (event_id, full_name, email, source) values
  ('10000000-0000-0000-0000-000000000021', 'Lola Remedios', 'lola@x.com', 'imported'),
  ('10000000-0000-0000-0000-000000000021', 'Maria Santos', 'maria1@x.com', 'imported'),
  ('10000000-0000-0000-0000-000000000021', 'Maria Santos', 'maria2@x.com', 'imported');
do $$
begin
  perform set_config('test.one_code', checkin_code, false) from public.events where slug = 'one-each';
  perform set_config('test.next_code', checkin_code, false) from public.events where slug = 'next-party';
  perform set_config('request.jwt.claim.sub', '', false);
end $$;
set role anon;
do $$
declare
  v jsonb;
  v_token text;
  v_code text := current_setting('test.one_code');
  v_phone text := repeat('a', 32);
begin
  v := public.self_check_in('one-each', 'Tito Boy', null, v_code, v_phone);
  v_token := v ->> 'ticket_token';
  if v_token is null or not (v ->> 'registered_now')::boolean then raise exception 'FAIL: first guest on a phone %', v; end if;

  -- A second guest from the same phone is refused, whether new or on the list.
  begin
    perform public.self_check_in('one-each', 'Tita Baby', null, v_code, v_phone);
    raise exception 'FAIL: a phone registered a second guest';
  exception when raise_exception then
    if sqlerrm <> 'device_already_used' then raise; end if;
  end;
  begin
    perform public.self_check_in('one-each', 'Lola Remedios', 'lola@x.com', v_code, v_phone);
    raise exception 'FAIL: a phone checked in a second guest';
  exception when raise_exception then
    if sqlerrm <> 'device_already_used' then raise; end if;
  end;

  -- The same guest again (the first answer was lost on the way) gets the same ticket back.
  v := public.self_check_in('one-each', ' tito  BOY', null, v_code, v_phone);
  if v ->> 'ticket_token' is distinct from v_token or not (v ->> 'already_checked_in')::boolean then
    raise exception 'FAIL: same guest on the same phone %', v;
  end if;

  -- That name from another phone adds nobody and gets no ticket.
  v := public.self_check_in('one-each', 'Tito Boy', null, v_code, repeat('b', 32));
  if not (v ->> 'already_checked_in')::boolean or v ->> 'ticket_token' is not null then
    raise exception 'FAIL: same name from another phone %', v;
  end if;

  -- One phone, two guests with the same name: the second stays free for its own guest.
  perform public.self_check_in('one-each', 'Maria Santos', null, v_code, repeat('c', 32));
  v := public.self_check_in('one-each', 'Maria Santos', null, v_code, repeat('c', 32));
  if not (v ->> 'already_checked_in')::boolean then raise exception 'FAIL: phone took both namesakes %', v; end if;

  -- The limit is per event, and a page loaded before phones had ids still works.
  v := public.self_check_in('next-party', 'Tita Baby', null, current_setting('test.next_code'), v_phone);
  if v ->> 'ticket_token' is null then raise exception 'FAIL: phone blocked at another event %', v; end if;
  v := public.self_check_in(p_slug => 'one-each', p_full_name => 'Old Page', p_email => null, p_code => v_code);
  if v ->> 'ticket_token' is null then raise exception 'FAIL: check-in without a phone id %', v; end if;
end $$;
reset role;

set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); end $$;
do $$
declare
  v jsonb;
  v_event uuid := '10000000-0000-0000-0000-000000000021';
begin
  -- The host checks in guests without phones one after another, even if a phone id is sent.
  v := public.self_check_in('one-each', 'Lola Remedios', null, null, repeat('a', 32));
  if (v ->> 'already_checked_in')::boolean then raise exception 'FAIL: host blocked by a phone id %', v; end if;
  v := public.self_check_in('one-each', 'Lolo Ambo', null, null, repeat('a', 32));
  if not (v ->> 'registered_now')::boolean then raise exception 'FAIL: host''s second guest %', v; end if;

  -- "Add walk-in" refuses a name already on the list, however it is typed.
  begin
    insert into public.guests (event_id, full_name, source) values (v_event, ' LOLO  ámbo ', 'walk_in');
    raise exception 'FAIL: walk-in added twice';
  exception when raise_exception then
    if sqlerrm <> 'guest_duplicate' then raise; end if;
  end;
  insert into public.guests (event_id, full_name, source) values (v_event, 'Lolo Ambo Jr', 'walk_in');
  insert into public.guests (event_id, full_name, source)
    values ('10000000-0000-0000-0000-000000000022', 'Lolo Ambo', 'walk_in');

  -- Undoing a check-in, or removing the guest, frees the phone that made it.
  delete from public.check_ins c using public.guests g
    where g.id = c.guest_id and g.event_id = v_event and g.name_key = 'tito boy';
  delete from public.guests where event_id = v_event and email = 'maria1@x.com';
  delete from public.guests where event_id = v_event and email = 'maria2@x.com';
end $$;
reset role;
do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
set role anon;
do $$
declare v jsonb;
begin
  v := public.self_check_in('one-each', 'Tita Baby', null, current_setting('test.one_code'), repeat('a', 32));
  if v ->> 'ticket_token' is null then raise exception 'FAIL: phone not freed by an undo %', v; end if;
  v := public.self_check_in('one-each', 'Maria Cruz', null, current_setting('test.one_code'), repeat('c', 32));
  if v ->> 'ticket_token' is null then raise exception 'FAIL: phone not freed by a removal %', v; end if;
end $$;
reset role;

-- Prize for the concurrency check (run separately by the test script).
insert into public.prizes (id, event_id, name, quantity) values
  ('30000000-0000-0000-0000-000000000099', '10000000-0000-0000-0000-000000000001', 'Race', 1);

\echo 'checks.sql: all checks passed'
