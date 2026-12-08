CREATE OR REPLACE FUNCTION public.login_branding_by_slug(_slug text)
RETURNS TABLE (id uuid, name text, logo_url text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT t.id, COALESCE(NULLIF(t.trade_name, ''), t.name)::text, t.logo_url::text
  FROM public.tenants AS t
  WHERE lower(t.slug) = lower(_slug) AND t.status = 'active'
  LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.login_branding_by_slug(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.login_branding_by_slug(text) TO anon, authenticated, service_role;
COMMENT ON FUNCTION public.login_branding_by_slug(text) IS 'Public presentation only (subdomain login). Does not grant workspace access.';