-- Phase 6/7 read-only inventory. Run in a trusted SQL editor. No row values returned.
begin read only;
set local statement_timeout = '10s';
select table_name, column_name, data_type, is_nullable
from information_schema.columns
where table_schema='public' and table_name in ('admin_settings','marketplace_orders')
and column_name in ('gemini_key','claude_key','openrouter_key','openai_key',
 'storefront_settings','category_tree','catalog_snapshot','featured_collections','order_backup',
 'razorpay_order_id','razorpay_payment_id','merchant_order_id','gateway_transaction_id')
order by 1,2;
select count(*) as settings_rows, count(gemini_key) as settings, count(claude_key) as trees,
 count(openrouter_key) as snapshots, count(openai_key) as shared_objects
from public.admin_settings;
-- Invalid JSON aborts the transaction. Stop and review the source before conversion.
with payload as (select nullif(trim(openai_key::text),'')::jsonb as doc from public.admin_settings)
select jsonb_typeof(doc) as shape, count(*) as total,
 count(*) filter(where doc ? 'orders') as with_orders,
 count(*) filter(where doc ? 'featured_exams') as with_featured_exams,
 count(*) filter(where jsonb_typeof(doc)='object' and
 (doc - 'orders' - 'featured_exams') <> '{}'::jsonb) as with_other_keys
from payload group by 1;
with ids as (select nullif(trim(razorpay_order_id::text),'') as merchant,
 nullif(trim(razorpay_payment_id::text),'') as txn from public.marketplace_orders)
select count(*) as orders, count(*)-count(merchant) as blank_merchant_ids,
 count(merchant)-count(distinct merchant) as repeated_merchant_ids,
 count(*)-count(txn) as blank_transactions,
 count(txn)-count(distinct txn) as repeated_transactions from ids;
select tablename,indexname from pg_indexes where schemaname='public'
and tablename in ('admin_settings','marketplace_orders');
rollback;
