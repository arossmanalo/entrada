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
  begin
    perform public.ticket_check_in('10000000-0000-0000-0000-000000000001', 'x');
    raise exception 'FAIL: anon can call ticket_check_in';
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
end $$;

-- 3. Self check-in: accent-insensitive match, idempotent; the ticket goes only to the
--    device that first checks a guest in.
do $$
declare v jsonb;
begin
  v := public.self_check_in('open-night', '  jose   PENA ');
  if (v ->> 'already_checked_in')::boolean or (v ->> 'registered_now')::boolean then
    raise exception 'FAIL: first self check-in %', v;
  end if;
  if v ->> 'ticket_token' is null then raise exception 'FAIL: first check-in got no ticket %', v; end if;
  if v ->> 'first_name' <> 'José' then raise exception 'FAIL: first name %', v; end if;

  v := public.self_check_in('open-night', 'José Peña');
  if not (v ->> 'already_checked_in')::boolean then raise exception 'FAIL: second check-in not idempotent %', v; end if;
  if v ->> 'ticket_token' is not null then raise exception 'FAIL: ticket handed to a second device'; end if;

  v := public.self_check_in('open-night', 'Someone', 'ANA@x.com');
  if (v ->> 'first_name') <> 'Ana' then raise exception 'FAIL: email match %', v; end if;

  v := public.self_check_in('open-night', 'Walk In Person');
  if not (v ->> 'registered_now')::boolean or v ->> 'ticket_token' is null then
    raise exception 'FAIL: walk-in registration %', v;
  end if;

  begin
    perform public.self_check_in('done-event', 'Late Person');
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
    perform public.self_check_in('open-night', 'x');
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
  -- Ticket scan: Ben has not checked in yet.
  v := public.ticket_check_in(
    '10000000-0000-0000-0000-000000000001',
    (select ticket_token from public.guests where id = '20000000-0000-0000-0000-000000000003')
  );
  if (v ->> 'already_checked_in')::boolean then raise exception 'FAIL: ticket scan %', v; end if;
  v := public.ticket_check_in(
    '10000000-0000-0000-0000-000000000001',
    (select ticket_token from public.guests where id = '20000000-0000-0000-0000-000000000003')
  );
  if not (v ->> 'already_checked_in')::boolean then raise exception 'FAIL: double scan %', v; end if;
  begin
    perform public.ticket_check_in('10000000-0000-0000-0000-000000000003',
      (select ticket_token from public.guests where id = '20000000-0000-0000-0000-000000000003'));
    raise exception 'FAIL: ticket accepted at another event';
  exception when raise_exception then
    if sqlerrm <> 'ticket_other_event' then raise; end if;
  end;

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

-- 7. Venue QR with a remembered ticket: checks in that guest only, idempotent,
--    refused for unknown tokens, other events' tickets, closed or draft events.
insert into public.guests (id, event_id, full_name, source) values
  ('20000000-0000-0000-0000-000000000021', '10000000-0000-0000-0000-000000000001', 'Remy Santos', 'imported'),
  ('20000000-0000-0000-0000-000000000022', '10000000-0000-0000-0000-000000000003', 'Closed Guest', 'imported');
do $$
begin
  perform set_config('test.remy', ticket_token, false) from public.guests where id = '20000000-0000-0000-0000-000000000021';
  perform set_config('test.closed', ticket_token, false) from public.guests where id = '20000000-0000-0000-0000-000000000022';
  perform set_config('test.draft', ticket_token, false) from public.guests where id = '20000000-0000-0000-0000-000000000009';
end $$;
set role anon;
do $$
declare v jsonb;
begin
  v := public.remembered_check_in('open-night', current_setting('test.remy'));
  if (v ->> 'already_checked_in')::boolean or v ->> 'first_name' <> 'Remy' then
    raise exception 'FAIL: remembered check-in %', v;
  end if;
  v := public.remembered_check_in('open-night', current_setting('test.remy'));
  if not (v ->> 'already_checked_in')::boolean then raise exception 'FAIL: remembered not idempotent %', v; end if;

  begin
    perform public.remembered_check_in('open-night', repeat('0', 32));
    raise exception 'FAIL: unknown token accepted';
  exception when raise_exception then
    if sqlerrm <> 'ticket_unknown' then raise; end if;
  end;
  begin
    perform public.remembered_check_in('open-night', current_setting('test.closed'));
    raise exception 'FAIL: other event ticket accepted';
  exception when raise_exception then
    if sqlerrm <> 'ticket_unknown' then raise; end if;
  end;
  begin
    perform public.remembered_check_in('done-event', current_setting('test.closed'));
    raise exception 'FAIL: closed event accepted';
  exception when raise_exception then
    if sqlerrm <> 'checkin_closed' then raise; end if;
  end;
  begin
    perform public.remembered_check_in('secret-draft', current_setting('test.draft'));
    raise exception 'FAIL: draft event accepted';
  exception when raise_exception then
    if sqlerrm <> 'event_not_found' then raise; end if;
  end;
end $$;
reset role;
do $$
begin
  if (select method from public.check_ins where guest_id = '20000000-0000-0000-0000-000000000021') <> 'self' then
    raise exception 'FAIL: remembered check-in method';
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
  perform public.reveal_award('42000000-0000-0000-0000-000000000001');
  raise exception 'FAIL: non-admin revealed an award';
exception when raise_exception then
  if sqlerrm <> 'not_admin' then raise; end if;
end $$;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); end $$;
do $$
begin
  begin
    perform public.reveal_award('42000000-0000-0000-0000-000000000003');
    raise exception 'FAIL: revealed an award nobody voted on';
  exception when raise_exception then
    if sqlerrm <> 'award_not_voted' then raise; end if;
  end;
  perform public.reveal_award('42000000-0000-0000-0000-000000000002');
  perform public.reveal_award('42000000-0000-0000-0000-000000000001');
  perform public.reveal_award('42000000-0000-0000-0000-000000000001');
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

-- Prize for the concurrency check (run separately by the test script).
insert into public.prizes (id, event_id, name, quantity) values
  ('30000000-0000-0000-0000-000000000099', '10000000-0000-0000-0000-000000000001', 'Race', 1);

\echo 'checks.sql: all checks passed'
