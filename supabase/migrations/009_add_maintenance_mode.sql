-- Allow 'maintenance' in qc_settings.prototype_mode
alter table public.qc_settings
  drop constraint if exists qc_settings_prototype_mode_check;

alter table public.qc_settings
  add constraint qc_settings_prototype_mode_check
  check (prototype_mode in ('live', 'pass_only', 'fail_only', 'maintenance'));
