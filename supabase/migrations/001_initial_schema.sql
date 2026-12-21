-- Diamond Melee QC Database Schema

-- 1. Configurable Pass/Fail rules controlled from the React web UI
create table if not exists public.qc_settings (
  id uuid primary key default gen_random_uuid(),
  pass_grades text[] not null default array['VVS', 'VS1', 'VS2'],
  auto_fail_defects text[] not null default array['chip', 'fracture', 'cavity'],
  updated_at timestamptz default now()
);

-- Seed default settings row if none exists
insert into public.qc_settings (pass_grades, auto_fail_defects)
select array['VVS', 'VS1', 'VS2'], array['chip', 'fracture', 'cavity']
where not exists (select 1 from public.qc_settings);

-- 2. Scan history log for batch reporting and future model training
create table if not exists public.stone_scans (
  id uuid primary key default gen_random_uuid(),
  batch_name text,
  input_source text check (input_source in ('webcam', 'upload')),
  verdict text not null check (verdict in ('PASS', 'FAIL')),
  possible_clarity text not null,
  findings jsonb not null default '[]'::jsonb,
  image_url text,
  latency_ms integer,
  created_at timestamptz default now()
);

create index if not exists idx_stone_scans_created_at on public.stone_scans (created_at desc);
create index if not exists idx_stone_scans_batch_name on public.stone_scans (batch_name);

-- Row Level Security policies for workbench usage
alter table public.qc_settings enable row level security;
alter table public.stone_scans enable row level security;

drop policy if exists "Allow all access to qc_settings" on public.qc_settings;
create policy "Allow all access to qc_settings"
  on public.qc_settings for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow all access to stone_scans" on public.stone_scans;
create policy "Allow all access to stone_scans"
  on public.stone_scans for all
  to anon, authenticated
  using (true)
  with check (true);

-- 3. Public storage bucket for cropped 640x640 stone images
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stone-images', 'stone-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "Public read stone-images" on storage.objects;
create policy "Public read stone-images"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'stone-images');

drop policy if exists "Allow upload stone-images" on storage.objects;
create policy "Allow upload stone-images"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'stone-images');

drop policy if exists "Allow delete stone-images" on storage.objects;
create policy "Allow delete stone-images"
  on storage.objects for delete
  to anon, authenticated
  using (bucket_id = 'stone-images');
