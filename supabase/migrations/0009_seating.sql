-- Phase 2, part 7: seat / table assignment. The admin sets tables and assigns guests (by
-- hand or from the guest import); each guest sees their own table on their phone. Nobody
-- else can look a guest up. Additive only.

create table public.seat_tables (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  capacity integer check (capacity is null or capacity between 1 and 500),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, event_id)
);
create unique index seat_tables_event_name on public.seat_tables (event_id, lower(name));

alter table public.guests
  add column table_id uuid,
  add constraint guests_table_fk foreign key (table_id, event_id)
    references public.seat_tables (id, event_id) on delete set null (table_id);
create index guests_table_idx on public.guests (table_id);

alter table public.seat_tables enable row level security;
create policy "admin full access" on public.seat_tables
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.seat_tables from anon;

-- Assign tables by name in one go (used after a guest import with a table column). Missing
-- tables are created; a null or empty name clears the guest's table.
-- p_assignments: [{ "guest_id": uuid, "table": text | null }, ...]
create or replace function public.assign_tables(p_event_id uuid, p_assignments jsonb)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  if jsonb_typeof(p_assignments) <> 'array' then
    raise exception 'tables_invalid';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_assignments) a
    where char_length(trim(coalesce(a ->> 'table', ''))) > 60
  ) then
    raise exception 'tables_invalid';
  end if;

  insert into public.seat_tables (event_id, name, sort_order)
  select p_event_id, t.name,
    (select coalesce(max(sort_order), -1) from public.seat_tables where event_id = p_event_id) + t.n
  from (
    select min(trim(a ->> 'table')) as name, row_number() over (order by min(trim(a ->> 'table'))) as n
    from jsonb_array_elements(p_assignments) a
    where trim(coalesce(a ->> 'table', '')) <> ''
    group by lower(trim(a ->> 'table'))
  ) t
  where not exists (
    select 1 from public.seat_tables s where s.event_id = p_event_id and lower(s.name) = lower(t.name)
  );

  update public.guests g
  set table_id = s.id
  from jsonb_array_elements(p_assignments) a
  left join public.seat_tables s
    on s.event_id = p_event_id and lower(s.name) = lower(trim(coalesce(a ->> 'table', '')))
  where g.id = (a ->> 'guest_id')::uuid and g.event_id = p_event_id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.guest_table(p_guest_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select s.name from public.guests g join public.seat_tables s on s.id = g.table_id where g.id = p_guest_id
$$;

revoke execute on function public.assign_tables(uuid, jsonb) from public, anon;
revoke execute on function public.guest_table(uuid) from public, anon, authenticated;
grant execute on function public.assign_tables(uuid, jsonb) to authenticated;
