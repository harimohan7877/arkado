-- Preview first. No changes to orders. Keep ARKADO_REVIEWS_ENABLED off until tested.
begin;
create table public.kit_reviews (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users(id) on delete cascade,
  merchant_order_id text not null,
  kit_id text not null check (length(kit_id) between 1 and 200),
  rating smallint not null check (rating between 1 and 5),
  body text not null check (length(btrim(body)) between 10 and 500),
  status text not null default 'pending' check (status in ('pending','published','rejected')),
  created_at timestamptz not null default now(),
  unique (buyer_id,kit_id),
  unique (merchant_order_id,kit_id)
);
alter table public.kit_reviews enable row level security;
revoke all on public.kit_reviews from public, anon, authenticated, service_role;
grant select, insert, update(status) on public.kit_reviews to service_role;
create index kit_reviews_public on public.kit_reviews (kit_id, created_at desc) where status='published';
create index kit_reviews_queue on public.kit_reviews (status, created_at);
commit;
