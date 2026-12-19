-- Isolated PostgreSQL rehearsal only. Both aliases read the original indexed fields.
-- No customer details or identifier values are returned.
begin;
set local lock_timeout = '1s';
set local statement_timeout = '10s';
create temporary view arkado_order_id_preview with (security_invoker = true) as
select id, razorpay_order_id as merchant_order_id,
       razorpay_payment_id as gateway_transaction_id, payment_status
from public.marketplace_orders;

select count(*) as rows_checked,
       count(*) filter (where p.merchant_order_id is distinct from o.razorpay_order_id
                          or p.gateway_transaction_id is distinct from o.razorpay_payment_id
                          or p.payment_status is distinct from o.payment_status) as mismatches,
       count(*) filter (where nullif(trim(p.merchant_order_id),'') is null) as blank_merchant_ids,
       count(p.merchant_order_id) - count(distinct p.merchant_order_id) as repeated_merchant_ids,
       count(*) filter (where p.payment_status = 'paid' and
                         nullif(trim(p.gateway_transaction_id),'') is null) as paid_for_review
from pg_temp.arkado_order_id_preview p join public.marketplace_orders o using (id);
rollback;
