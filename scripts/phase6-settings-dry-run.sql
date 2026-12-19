-- Run on isolated PostgreSQL only. Transaction rolls back, including the view.
-- This is a read model. Existing integrations continue writing the legacy fields.
begin;
set local lock_timeout = '1s';
set local statement_timeout = '10s';
create temporary view arkado_settings_preview with (security_invoker = true) as
select id, updated_at, gemini_key as storefront_settings, claude_key as category_tree,
       openrouter_key as catalog_snapshot,
       openai_key::jsonb -> 'featured_exams' as featured_collections,
       openai_key::jsonb -> 'orders' as order_backup,
       openai_key::jsonb - 'featured_exams' - 'orders' as extra_settings
from public.admin_settings;

-- Only aggregate counts leave PostgreSQL. Reject incompatible or incomplete records.
select count(*) as rows_checked,
       count(*) filter (where
         jsonb_typeof(p.storefront_settings::jsonb) is distinct from 'object'
         or jsonb_typeof(p.category_tree::jsonb) is distinct from 'array'
         or jsonb_typeof(p.catalog_snapshot::jsonb) is distinct from 'array'
         or jsonb_typeof(p.featured_collections) is distinct from 'array'
         or jsonb_typeof(p.order_backup) is distinct from 'array'
         or jsonb_typeof(p.extra_settings) is distinct from 'object'
         or p.storefront_settings is distinct from a.gemini_key
         or p.category_tree is distinct from a.claude_key
         or p.catalog_snapshot is distinct from a.openrouter_key
         or (p.extra_settings || jsonb_build_object('featured_exams',p.featured_collections,
             'orders',p.order_backup)) is distinct from a.openai_key::jsonb
       ) as mismatches
from pg_temp.arkado_settings_preview p join public.admin_settings a using(id);
rollback;
