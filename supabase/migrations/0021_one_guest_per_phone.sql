-- One guest per phone and one entry per name. Until now only the phone's own memory kept it
-- from checking in a second guest, "Add walk-in" never looked for the name on the list, and
-- two people sending the same new name at the same moment were both added.
-- Guests without a phone are still checked in by the host, whose device has no limit.

-- A random id the guest's browser makes up and keeps. Null for host check-ins and for guests
-- who checked in before this migration. Undoing a check-in frees the phone.
alter table public.check_ins
  add column device_id text check (device_id ~ '^[0-9a-f]{32}$');
create unique index check_ins_event_device_idx on public.check_ins (event_id, device_id);

-- Everyone adding to one event's list takes turns, so each sees the names added before.
create function public.lock_guest_list(p_event_id uuid)
returns void
language sql
volatile
set search_path = ''
as $$
  select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('guest-list:' || p_event_id::text, 0))
$$;
revoke execute on function public.lock_guest_list(uuid) from public, anon, authenticated;

-- Imported lists are left out: they skip their own duplicates, and may hold two people with
-- the same name and different emails.
create function public.refuse_duplicate_guest()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_guest_list(new.event_id);
  if exists (
    select 1 from public.guests g
    where g.event_id = new.event_id and g.name_key = public.normalize_name(new.full_name)
  ) then
    raise exception 'guest_duplicate' using hint = 'That name is already on the guest list.';
  end if;
  return new;
end;
$$;
revoke execute on function public.refuse_duplicate_guest() from public, anon, authenticated;

create trigger guests_refuse_duplicate
  before insert on public.guests
  for each row
  when (new.source <> 'imported')
  execute function public.refuse_duplicate_guest();

-- Replaced rather than overloaded, so a call without p_device (a page loaded before this
-- change) still finds exactly one function.
drop function public.self_check_in(text, text, text, text);

create function public.self_check_in(
  p_slug text,
  p_full_name text,
  p_email text default null,
  p_code text default null,
  p_device text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_host boolean := public.is_admin();
  v_name text := trim(regexp_replace(coalesce(p_full_name, ''), '\s+', ' ', 'g'));
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_device text := case when not v_host then p_device end;
  v_same_phone boolean := false;
  v_guest public.guests%rowtype;
  v_guest_id uuid;
  v_created boolean := false;
  v_inserted integer;
  v_recent integer;
begin
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'name_invalid' using hint = 'Enter your full name.';
  end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$') then
    raise exception 'email_invalid' using hint = 'Check the email address.';
  end if;

  select * into v_event from public.events where slug = p_slug;
  if not found or v_event.status = 'draft' then
    raise exception 'event_not_found';
  end if;
  if v_event.status <> 'open' then
    raise exception 'checkin_closed';
  end if;
  if not v_host then
    if not v_event.self_checkin_enabled then
      raise exception 'checkin_closed';
    end if;
    if p_code is distinct from v_event.checkin_code then
      raise exception 'checkin_code_invalid';
    end if;
  end if;

  perform public.lock_guest_list(v_event.id);

  if v_device is not null then
    select g.* into v_guest
    from public.check_ins c
    join public.guests g on g.id = c.guest_id
    where c.event_id = v_event.id and c.device_id = v_device;
    if found then
      -- The same guest again means the first answer never reached the phone.
      if v_guest.name_key <> public.normalize_name(v_name)
         and (v_email is null or lower(v_guest.email) is distinct from v_email) then
        raise exception 'device_already_used' using hint = 'This phone has already checked a guest in.';
      end if;
      v_same_phone := true;
      v_guest_id := v_guest.id;
    end if;
  end if;

  if v_guest_id is null and v_email is not null then
    select g.id into v_guest_id
    from public.guests g
    where g.event_id = v_event.id and lower(g.email) = v_email
    order by g.created_at
    limit 1;
  end if;

  if v_guest_id is null then
    -- Same name twice on the list: take one not yet checked in.
    select g.id into v_guest_id
    from public.guests g
    left join public.check_ins c on c.guest_id = g.id
    where g.event_id = v_event.id and g.name_key = public.normalize_name(v_name)
    order by (c.id is not null), g.created_at
    limit 1;
  end if;

  if v_guest_id is null then
    if not v_host then
      select count(*) into v_recent
      from public.guests g
      where g.event_id = v_event.id and g.source = 'self' and g.created_at > now() - interval '1 minute';
      if v_recent >= 120 then
        raise exception 'rate_limited' using hint = 'Too many sign-ins at once. Try again in a minute.';
      end if;
    end if;

    insert into public.guests (event_id, full_name, email, source)
    values (v_event.id, v_name, v_email, case when v_host then 'walk_in' else 'self' end)
    returning id into v_guest_id;
    v_created := true;
  end if;

  insert into public.check_ins (event_id, guest_id, method, device_id)
  values (v_event.id, v_guest_id, case when v_host then 'staff' else 'self' end, v_device)
  on conflict (guest_id) do nothing;
  get diagnostics v_inserted = row_count;

  -- The token goes only to the guest's own phone: on the check-in that happened now, or to
  -- the phone that made it. Typing someone else's name later never hands over their place.
  return (
    select jsonb_build_object(
      'first_name', public.first_name(g.full_name),
      'already_checked_in', v_inserted = 0,
      'registered_now', v_created,
      'ticket_token', case when not v_host and (v_inserted = 1 or v_same_phone) then g.ticket_token end
    )
    from public.guests g
    where g.id = v_guest_id
  );
end;
$$;

revoke execute on function public.self_check_in(text, text, text, text, text) from public;
grant execute on function public.self_check_in(text, text, text, text, text) to anon, authenticated;
