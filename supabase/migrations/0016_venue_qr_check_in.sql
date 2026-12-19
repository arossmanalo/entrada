-- Guests check themselves in only after scanning the venue QR, which carries a per-event
-- code. Typing a name without that code works only for the signed-in host, for guests
-- without a phone. Personal tickets are gone: a guest's phone keeps its token after its
-- one check-in, and nothing else hands tokens out.

-- Volatile default: every existing event gets its own code when the column is added.
alter table public.events
  add column checkin_code text not null default encode(extensions.gen_random_bytes(12), 'hex');

-- Never returns the code: public_event is open to anyone who knows the slug.
create or replace function public.public_event(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', e.name,
    'slug', e.slug,
    'starts_at', e.starts_at,
    'venue', e.venue,
    'timezone', e.timezone,
    'status', e.status,
    'theme', e.theme,
    'logo_path', e.logo_path,
    'banner_path', e.banner_path,
    'self_checkin_enabled', e.self_checkin_enabled,
    'checkin_locked', true,
    'checked_in_count', (select count(*) from public.check_ins c where c.event_id = e.id)
  )
  from public.events e
  where e.slug = p_slug and e.status <> 'draft'
$$;

-- The old signature took no code; dropping it closes that way in.
drop function public.self_check_in(text, text, text);

create function public.self_check_in(
  p_slug text,
  p_full_name text,
  p_email text default null,
  p_code text default null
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

  if v_email is not null then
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

  insert into public.check_ins (event_id, guest_id, method)
  values (v_event.id, v_guest_id, case when v_host then 'staff' else 'self' end)
  on conflict (guest_id) do nothing;
  get diagnostics v_inserted = row_count;

  -- The token goes only to the guest's own phone, and only on the check-in that happened
  -- now, so typing someone else's name later never hands over their place.
  return (
    select jsonb_build_object(
      'first_name', public.first_name(g.full_name),
      'already_checked_in', v_inserted = 0,
      'registered_now', v_created,
      'ticket_token', case when v_inserted = 1 and not v_host then g.ticket_token end
    )
    from public.guests g
    where g.id = v_guest_id
  );
end;
$$;

revoke execute on function public.self_check_in(text, text, text, text) from public;
grant execute on function public.self_check_in(text, text, text, text) to anon, authenticated;

-- Ticket-only ways in, no longer used by the app.
drop function public.remembered_check_in(text, text);
drop function public.public_ticket(text, text);
drop function public.ticket_check_in(uuid, text);
