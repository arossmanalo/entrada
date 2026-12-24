#!/usr/bin/env bash
# Runs the migrations and access/raffle checks against a throwaway database on a local
# Postgres (not Supabase). Connection comes from the usual PGHOST/PGPORT/PGUSER variables.
#   PGPORT=54329 PGUSER=postgres bash scripts/test-db.sh
set -euo pipefail
cd "$(dirname "$0")/.."

DB=entrada_test
psql -q -d postgres -c "drop database if exists $DB" -c "create database $DB"

run() { psql -q -d "$DB" -v ON_ERROR_STOP=1 "$@"; }
run -f supabase/tests/stubs.sql 2>/dev/null
for migration in supabase/migrations/*.sql; do
  run -f "$migration"
done
run -f supabase/tests/checks.sql

# Ten simultaneous draws on a prize with quantity 1 must produce exactly one winner.
for _ in $(seq 1 10); do
  psql -q -d "$DB" -tA -c "set role authenticated;
    select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
    select public.draw_winner('30000000-0000-0000-0000-000000000099', 'race');" >/dev/null 2>&1 &
done
wait
winners=$(psql -d "$DB" -tA -c "select count(*) from public.draws where prize_id = '30000000-0000-0000-0000-000000000099'")
if [ "$winners" != "1" ]; then
  echo "FAIL: $winners winners for a prize of quantity 1"
  exit 1
fi
echo "concurrent draw: exactly one winner"

# Ten guests pressing the trivia button together: one gets the floor, and only one is told so.
question=$(psql -d "$DB" -tA -c "select q.id from public.trivia_questions q
  join public.trivias t on t.id = q.trivia_id where t.status = 'live' and t.phase = 'open'")
# Holding the trivia for a moment makes all ten queue for it, so they really do collide.
psql -q -d "$DB" -c "begin" -c "select 1 from public.trivias where status = 'live' for update" \
  -c "select pg_sleep(2)" -c "commit" >/dev/null &
sleep 0.5
presses=$(for guest in $(seq 1 10); do
  psql -q -d "$DB" -tA -c "set role anon;
    select public.buzz_trivia('trivia-night', 'trivia-ticket-$guest', '$question');" &
done; wait)
told=$(grep -c '^t$' <<<"$presses" || true)
answered=$(grep -c '^[tf]$' <<<"$presses" || true)
holders=$(psql -d "$DB" -tA -c "select count(*) from public.trivia_attempts where question_id = '$question'")
if [ "$told" != "1" ] || [ "$holders" != "1" ] || [ "$answered" != "10" ]; then
  echo "FAIL: $told of $answered guests were told they pressed first, $holders hold the floor"
  exit 1
fi
echo "simultaneous trivia presses: exactly one guest has the floor"

# Ten phones sending the same new name together add one guest, and one phone sending ten
# names together checks in one. Holding the event's list for a moment makes them collide.
code=$(psql -d "$DB" -tA -c "select checkin_code from public.events where slug = 'one-each'")
hold_guest_list() {
  psql -q -d "$DB" -c "begin" \
    -c "select public.lock_guest_list('10000000-0000-0000-0000-000000000021')" \
    -c "select pg_sleep(2)" -c "commit" >/dev/null &
  sleep 0.5
}
sign_in() {
  psql -q -d "$DB" -tA -c "set role anon;
    select public.self_check_in('one-each', '$1', null, '$code', '$2');" 2>&1 &
}
hold_guest_list
same_told=$(for phone in $(seq 0 9); do sign_in 'Same Moment' "d000000000000000000000000000000$phone"; done; wait)
wait
hold_guest_list
crowded_told=$(for guest in $(seq 0 9); do sign_in "Crowded Phone $guest" 'e0000000000000000000000000000000'; done; wait)
wait
same=$(psql -d "$DB" -tA -c "select count(*) from public.guests where name_key = 'same moment'")
crowded=$(psql -d "$DB" -tA -c "select count(*) from public.guests where name_key like 'crowded phone %'")
already=$(grep -c '"already_checked_in": true' <<<"$same_told" || true)
refused=$(grep -c 'ERROR:  device_already_used' <<<"$crowded_told" || true)
if [ "$same" != "1" ] || [ "$already" != "9" ]; then
  echo "FAIL: $same entries for one name sent ten times, $already phones told it was already checked in"
  exit 1
fi
if [ "$crowded" != "1" ] || [ "$refused" != "9" ]; then
  echo "FAIL: $crowded guests from one phone, $refused refusals"
  exit 1
fi
echo "simultaneous sign-ins: one entry per name, one guest per phone"
