REVOKE ALL ON public.push_outbox, public.push_tickets, public.push_dispatch_config, public.push_devices FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.push_devices TO authenticated;