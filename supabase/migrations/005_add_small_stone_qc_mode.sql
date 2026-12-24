-- Add qc_mode ('small_stone' | 'detailed') and verdict_reason for Small Stone QC mode
alter table public.stone_scans
  add column if not exists qc_mode text default 'detailed',
  add column if not exists verdict_reason text;
