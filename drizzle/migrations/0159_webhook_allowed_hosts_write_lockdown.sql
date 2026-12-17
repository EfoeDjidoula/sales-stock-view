REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.webhook_allowed_hosts FROM anon, authenticated;
REVOKE ALL ON public.webhook_allowed_hosts FROM anon;
GRANT SELECT ON public.webhook_allowed_hosts TO authenticated;