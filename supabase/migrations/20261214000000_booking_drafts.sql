-- Abandoned booking-form drafts: captured when a visitor picks a date, time
-- and enters their email but doesn't finish payment. The marketing sweep
-- emails them a reminder; recovered_at marks bookings that completed.
-- email is stored lowercased by the API so the plain unique constraint works
-- with PostgREST upserts.
create table if not exists public.booking_drafts (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text,
  date date not null,
  time_slot text not null,
  people int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  recovered_at timestamptz,
  unique (email, date, time_slot)
);
create index if not exists booking_drafts_updated_idx on public.booking_drafts (updated_at);
alter table public.booking_drafts enable row level security;
