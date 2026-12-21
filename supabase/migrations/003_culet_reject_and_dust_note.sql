-- Enable culet auto-reject by default and add surface dust check note column
update public.qc_settings
set auto_fail_defects = array(
  select distinct unnest(array_append(auto_fail_defects, 'culet'))
),
updated_at = now();

alter table public.stone_scans
  add column if not exists dust_note text;
