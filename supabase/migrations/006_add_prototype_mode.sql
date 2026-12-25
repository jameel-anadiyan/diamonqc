-- Add prototype_mode ('live' | 'pass_only' | 'fail_only') to qc_settings for /control page
alter table public.qc_settings
  add column if not exists prototype_mode text not null default 'live'
  check (prototype_mode in ('live', 'pass_only', 'fail_only'));
