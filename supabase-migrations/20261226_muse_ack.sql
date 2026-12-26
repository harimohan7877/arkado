begin;
set local lock_timeout='500ms';
alter table public.marketplace_orders add column if not exists muse_ack_at timestamptz;
-- Replace the initial order lookup, returning only the items needed for verification.
create or replace function public.arkado_muse_accept(mid text)
returns jsonb language sql security invoker set search_path = '' as $$
  update public.marketplace_orders
  set muse_ack_at = coalesce(muse_ack_at, statement_timestamp())
  where razorpay_order_id = mid and payment_status = 'paid'
    and delivery_status = 'pending_link' and mid ~ '^ARK-[0-9]{4}-[A-Z0-9]{8}$'
    and jsonb_typeof(items::jsonb) = 'array' and items::jsonb <> '[]'::jsonb
  returning jsonb_build_object('items',items,'payment_status',payment_status,
    'delivery_status',delivery_status,'muse_ack_at',muse_ack_at)
$$;
revoke all on function public.arkado_muse_accept(text) from public, anon, authenticated;
grant execute on function public.arkado_muse_accept(text) to service_role;
commit;
