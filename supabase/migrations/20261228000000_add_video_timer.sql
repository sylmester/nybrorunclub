-- null and 'manual' both mean the keypad timer
alter table public.races
  add column if not exists timer_mode text
    check (timer_mode in ('manual', 'video')),
  add column if not exists detector_seen_at timestamptz;

-- Finish line crossings reported by the bib detector
create table if not exists public.crossings (
  id uuid primary key default gen_random_uuid(),
  race_id uuid not null references public.races (id) on delete cascade,
  participant_id uuid references public.participants (id) on delete cascade,
  -- the lap this crossing counted as, or null when it did not count
  lap_id uuid references public.laps (id) on delete set null,
  -- what the detector read, or null when the bib was unreadable
  bib_number int,
  crossed_at timestamptz not null,
  status text not null check (status in ('review', 'assigned', 'dismissed')),
  -- true when an official typed the bib
  reviewed boolean not null default false,
  photo_path text,
  created_at timestamptz not null default now()
);

create index if not exists crossings_race_id_status_idx
  on public.crossings (race_id, status);
create index if not exists crossings_participant_id_idx
  on public.crossings (participant_id);

-- No policies: only the service role can read or write crossings
alter table public.crossings enable row level security;

-- Private: photos are only served to logged-in admins, through the website
insert into storage.buckets (id, name, public)
values ('crossing-photos', 'crossing-photos', false)
on conflict (id) do nothing;
