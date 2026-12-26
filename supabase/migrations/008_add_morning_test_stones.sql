-- Separate isolated table for mandatory daily Morning 6-Stone Test (no connection to stone_scans)
create table if not exists public.morning_test_stones (
  id uuid primary key default gen_random_uuid(),
  test_date date not null,
  slot_number integer not null check (slot_number between 1 and 6),
  verdict text not null check (verdict in ('PASS', 'FAIL')),
  input_source text check (input_source in ('webcam', 'upload')),
  image_url text,
  created_at timestamptz default now(),
  unique (test_date, slot_number)
);

create index if not exists idx_morning_test_stones_date
  on public.morning_test_stones (test_date desc, slot_number asc);

alter table public.morning_test_stones enable row level security;

drop policy if exists "Allow all access to morning_test_stones" on public.morning_test_stones;
create policy "Allow all access to morning_test_stones"
  on public.morning_test_stones for all
  to anon, authenticated
  using (true)
  with check (true);
