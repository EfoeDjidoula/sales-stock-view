CREATE OR REPLACE FUNCTION public.login_branding(_tenant_id uuid)
RETURNS TABLE (name text, logo_url text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(NULLIF(t.trade_name, ''), t.name)::text, t.logo_url::text
  FROM public.tenants AS t
  WHERE t.id = _tenant_id AND t.status = 'active'
  LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.login_branding(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.login_branding(uuid) TO anon, authenticated, service_role;
COMMENT ON FUNCTION public.login_branding(uuid) IS 'Public presentation only, exact active workspace lookup. Does not expose tenant business data or grant workspace access.';