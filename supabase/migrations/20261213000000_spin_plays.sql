-- Spin-to-win plays: anonymous spins recorded with IP/UA, prizes claimed
-- later by a registered customer account. Service-role access only — the
-- API routes use supabaseAdmin, so no RLS policies are needed (deny by default).

create table if not exists public.spin_plays (
  id uuid primary key default gen_random_uuid(),
  session_token text not null,
  customer_id uuid references public.customers(id) on delete set null,
  ip text,
  user_agent text,
  segment_index int not null,
  prize_label text not null,
  discount_type text,
  discount_value numeric,
  discount_code text,
  status text not null default 'unclaimed' check (status in ('unclaimed', 'claimed', 'lost')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);

create index if not exists spin_plays_session_token_idx on public.spin_plays (session_token);
create index if not exists spin_plays_customer_idx on public.spin_plays (customer_id);
create index if not exists spin_plays_status_idx on public.spin_plays (status);

alter table public.spin_plays enable row level security;
-- No policies: anon/authenticated get nothing; only service_role (API) reads/writes.
