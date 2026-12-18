-- Venue QR check-in without typing: a phone that has opened the guest's personal ticket
-- link remembers the token and sends it when the guest scans the QR posted at the venue.
-- Same rules as typing a name (event open, self check-in on); the token is the secret.
create or replace function public.remembered_check_in(p_slug text, p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_guest_id uuid;
  v_inserted integer;
begin
  select * into v_event from public.events where slug = p_slug;
  if not found or v_event.status = 'draft' then
    raise exception 'event_not_found';
  end if;
  if v_event.status <> 'open' or not v_event.self_checkin_enabled then
    raise exception 'checkin_closed';
  end if;

  select g.id into v_guest_id
  from public.guests g
  where g.event_id = v_event.id and g.ticket_token = p_token;
  if v_guest_id is null then
    raise exception 'ticket_unknown';
  end if;

  insert into public.check_ins (event_id, guest_id, method)
  values (v_event.id, v_guest_id, 'self')
  on conflict (guest_id) do nothing;
  get diagnostics v_inserted = row_count;

  return jsonb_build_object(
    'first_name', (select public.first_name(full_name) from public.guests where id = v_guest_id),
    'already_checked_in', v_inserted = 0
  );
end;
$$;

revoke execute on function public.remembered_check_in(text, text) from public;
grant execute on function public.remembered_check_in(text, text) to anon, authenticated;
