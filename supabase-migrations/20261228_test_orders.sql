-- Admin visibility only. Do not change payment, delivery or recovery state.
alter table public.marketplace_orders add column if not exists test_archived_at timestamptz;
