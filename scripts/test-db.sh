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
