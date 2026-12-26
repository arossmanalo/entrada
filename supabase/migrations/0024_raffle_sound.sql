-- Whether the raffle plays its sounds on the main screen. Kept with the event, so the host can
-- switch it from any device and the main screen follows.

alter table public.events add column raffle_sound boolean not null default true;

create or replace function public.ping_raffle_sound()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.ping_wall(new.id, 'raffle');
  return null;
end;
$$;

create trigger events_raffle_sound_ping after update on public.events
  for each row when (new.raffle_sound is distinct from old.raffle_sound)
  execute function public.ping_raffle_sound();

revoke execute on function public.ping_raffle_sound() from public, anon, authenticated;
