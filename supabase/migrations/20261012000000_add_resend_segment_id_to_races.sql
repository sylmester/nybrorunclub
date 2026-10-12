alter table public.races
  add column if not exists resend_segment_id text;

create unique index if not exists races_resend_segment_id_key
  on public.races (resend_segment_id)
  where resend_segment_id is not null;
