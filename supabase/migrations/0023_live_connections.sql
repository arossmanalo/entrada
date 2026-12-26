-- How many pages are connected to the live updates right now, for the host to keep an eye on.
-- Supabase only counts them behind a secret key, and its own presence feature would message
-- every phone each time one joins or leaves. So each connected page says "still here" twice a
-- minute, and the host's page counts the ones heard from lately.

-- Worthless after a crash, so it skips the write-ahead log.
create unlogged table public.live_pages (
  id uuid primary key,
  seen_at timestamptz not null default now()
);

-- No policies: it is only reached through the two functions below.
alter table public.live_pages enable row level security;

create or replace function public.page_alive(p_page uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Anyone can call this with made-up ids, so the table can only grow so far.
  if p_page is null or (select count(*) from public.live_pages) >= 5000 then
    return;
  end if;
  insert into public.live_pages (id) values (p_page)
  on conflict (id) do update set seen_at = now();
end;
$$;

-- Across every event, because Supabase's limit is for the whole project.
create or replace function public.live_page_count()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  -- Skipping rows in use, so clearing up never waits for a page that is just coming back.
  delete from public.live_pages
  where id in (
    select id from public.live_pages
    where seen_at < now() - interval '5 minutes'
    for update skip locked
  );
  -- Two reports half a minute apart, and some room for a slow phone.
  return (select count(*) from public.live_pages where seen_at > now() - interval '75 seconds');
end;
$$;

revoke execute on function public.page_alive(uuid) from public;
revoke execute on function public.live_page_count() from public, anon;
grant execute on function public.page_alive(uuid) to anon, authenticated;
grant execute on function public.live_page_count() to authenticated;
