-- Enable poor_polish auto-reject by default and add polish tracking columns
update public.qc_settings
set auto_fail_defects = array(
  select distinct unnest(array_append(auto_fail_defects, 'poor_polish'))
),
updated_at = now();

alter table public.stone_scans
  add column if not exists polish_status text default 'good',
  add column if not exists polish_note text;
