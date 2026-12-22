-- How long a prize's draw plays on the main screen, so a bigger prize can keep the room
-- waiting longer. The screen reads it from the prize; drawing itself doesn't change.

alter table public.prizes
  add column draw_seconds integer not null default 12 check (draw_seconds between 8 and 60);
