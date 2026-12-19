-- Phase 6, additive. Run in isolation first. No product or payment writes.
begin;
set local lock_timeout = '1s';
set local statement_timeout = '10s';
create or replace view public.arkado_storefront_config
with (security_invoker = true) as
select id, updated_at, gemini_key as storefront_settings, claude_key as category_tree,
  jsonb_build_object(
    'featured_exams', openai_key::jsonb -> 'featured_exams',
    'new_arrivals', openai_key::jsonb -> 'new_arrivals'
  ) as featured_collections
from public.admin_settings;
revoke all on public.arkado_storefront_config from public, anon, authenticated, service_role;
grant select on public.arkado_storefront_config to service_role;
commit;
-- Rollback after disabling ARKADO_SETTINGS_VIEW on all deployments:
-- drop view public.arkado_storefront_config;
