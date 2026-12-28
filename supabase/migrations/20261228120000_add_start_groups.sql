-- Distances in the same race can start at different times. Both columns are
-- keyed by the distance in laps, and null when everyone starts together.
alter table public.races
  -- planned time of day, e.g. {"42": "09:30", "28": "10:00"}
  add column if not exists start_times jsonb,
  -- when each distance really started, or null while it waits
  add column if not exists group_started_at jsonb;
