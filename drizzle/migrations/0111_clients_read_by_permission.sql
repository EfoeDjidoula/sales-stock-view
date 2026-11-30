DROP POLICY IF EXISTS "Owner or admin/manager can view clients" ON public.clients;
DROP POLICY IF EXISTS "Owner or admin/manager can update clients" ON public.clients;
DROP POLICY IF EXISTS "Owner or admin/manager can delete clients" ON public.clients;

CREATE POLICY "Clients visible by permission" ON public.clients FOR SELECT TO authenticated
USING (
  (select auth.uid()) = user_id
  OR public.is_platform_admin((select auth.uid()))
  OR public.has_permission((select auth.uid()), 'clients.view')
  OR public.has_permission((select auth.uid()), 'b2b.view')
  OR public.has_permission((select auth.uid()), 'lifting_orders.view')
  OR public.has_permission((select auth.uid()), 'transport.view')
  OR public.has_permission((select auth.uid()), 'supplies.view')
  OR public.has_permission((select auth.uid()), 'delivery_notes.view')
);

CREATE POLICY "Clients editable by permission" ON public.clients FOR UPDATE TO authenticated
USING ((select auth.uid()) = user_id OR public.is_platform_admin((select auth.uid())) OR public.has_permission((select auth.uid()), 'clients.edit'));

CREATE POLICY "Clients deletable by permission" ON public.clients FOR DELETE TO authenticated
USING ((select auth.uid()) = user_id OR public.is_platform_admin((select auth.uid())) OR public.has_permission((select auth.uid()), 'clients.delete'));