CREATE POLICY "Granular read" ON public.supply_request_events AS RESTRICTIVE FOR SELECT TO authenticated USING ((select public.has_permission((select auth.uid()),'supplies.view')));
CREATE POLICY "Granular read" ON public.depot_lifting_orders AS RESTRICTIVE FOR SELECT TO authenticated USING ((select public.has_permission((select auth.uid()),'lifting_orders.view')));
CREATE POLICY "Granular read" ON public.depot_lifting_lines AS RESTRICTIVE FOR SELECT TO authenticated USING ((select public.has_permission((select auth.uid()),'lifting_orders.view')));
CREATE POLICY "Granular read" ON public.logistics_drivers AS RESTRICTIVE FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM unnest(ARRAY['drivers.view','fleet.view','transport.view','lifting_orders.view']) c WHERE public.has_permission((select auth.uid()),c)));
CREATE POLICY "Granular read" ON public.logistics_trips AS RESTRICTIVE FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM unnest(ARRAY['transport.view','lifting_orders.view','supplies.view','delivery_notes.view']) c WHERE public.has_permission((select auth.uid()),c)));

CREATE OR REPLACE FUNCTION public.is_platform_admin(_user_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (_user_id = auth.uid() OR auth.uid() IS NULL
          OR EXISTS (SELECT 1 FROM public.platform_admins me JOIN public.profiles mp ON mp.user_id = me.user_id AND coalesce(mp.is_active, true) WHERE me.user_id = auth.uid()))
     AND EXISTS (SELECT 1 FROM public.platform_admins pa JOIN public.profiles p ON p.user_id = pa.user_id AND coalesce(p.is_active, true) WHERE pa.user_id = _user_id)
$function$;

CREATE POLICY "Drill requires HSE manager" ON public.hse_events AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (kind <> 'fire_drill' OR (select public.has_permission((select auth.uid()),'hse.manage')));
CREATE POLICY "Drill update requires HSE manager" ON public.hse_events AS RESTRICTIVE FOR UPDATE TO authenticated USING (kind <> 'fire_drill' OR (select public.has_permission((select auth.uid()),'hse.manage'))) WITH CHECK (kind <> 'fire_drill' OR (select public.has_permission((select auth.uid()),'hse.manage')));

DO $$ DECLARE d text; BEGIN
  d := pg_get_functiondef('public.hse_action(text,uuid,text,text,jsonb)'::regprocedure);
  IF position('IF n.severity = ''critical'' AND n.closure_submitted_by = uid' in d) = 0 THEN RAISE EXCEPTION 'hse_action pattern not found'; END IF;
  d := replace(d, 'IF n.severity = ''critical'' AND n.closure_submitted_by = uid THEN RAISE EXCEPTION ''Une non-conformité critique doit être validée par une autre personne''',
                  'IF n.closure_submitted_by = uid THEN RAISE EXCEPTION ''La clôture doit être validée par une autre personne''');
  EXECUTE d;
END $$;