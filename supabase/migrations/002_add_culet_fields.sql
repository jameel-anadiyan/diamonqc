-- Add dedicated culet tracking columns to stone_scans
alter table public.stone_scans
  add column if not exists culet_status text default 'none',
  add column if not exists culet_note text;
