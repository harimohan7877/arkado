-- The legacy description contains the original kit record and can also
-- carry a paid delivery link. Only the server reads either protected field.
BEGIN;
REVOKE SELECT ON TABLE public.marketplace_products FROM PUBLIC, anon, authenticated;
REVOKE SELECT (drive_url, description) ON TABLE public.marketplace_products FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, title, exam_name, group_name, type, price, sale_price, pages,
              language, cover_image, is_active, created_at)
  ON TABLE public.marketplace_products TO anon, authenticated;
GRANT SELECT (drive_url, description) ON TABLE public.marketplace_products TO service_role;
DO $$
BEGIN
  IF has_column_privilege('anon', 'public.marketplace_products', 'drive_url', 'SELECT')
     OR has_column_privilege('authenticated', 'public.marketplace_products', 'drive_url', 'SELECT')
     OR has_column_privilege('anon', 'public.marketplace_products', 'description', 'SELECT')
     OR has_column_privilege('authenticated', 'public.marketplace_products', 'description', 'SELECT')
     OR NOT has_column_privilege('service_role', 'public.marketplace_products', 'drive_url', 'SELECT')
     OR NOT has_column_privilege('service_role', 'public.marketplace_products', 'description', 'SELECT')
  THEN
    RAISE EXCEPTION 'Unexpected effective marketplace delivery permissions; migration rolled back';
  END IF;
END
$$;
COMMIT;
