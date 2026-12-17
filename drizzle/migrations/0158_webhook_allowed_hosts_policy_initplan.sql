DROP POLICY "webhook allowed hosts platform read" ON public.webhook_allowed_hosts;
CREATE POLICY "webhook allowed hosts platform read"
ON public.webhook_allowed_hosts FOR SELECT TO authenticated
USING (public.is_platform_admin((select auth.uid())));