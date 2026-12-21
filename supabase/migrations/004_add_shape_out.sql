-- Enable shape_out auto-reject by default and add shape tracking columns
update public.qc_settings
set auto_fail_defects = array(
  select distinct unnest(array_append(auto_fail_defects, 'shape_out'))
),
updated_at = now();

alter table public.stone_scans
  add column if not exists shape_status text default 'round',
  add column if not exists shape_note text;
