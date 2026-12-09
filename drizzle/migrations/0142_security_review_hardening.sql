-- 1. Ventes : écriture réservée à sales.create / sales.edit
CREATE POLICY "Exact sales write insert" ON public.closure_sales AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK ((select public.has_permission((select auth.uid()),'sales.create')) OR (select public.has_permission((select auth.uid()),'sales.edit')));
CREATE POLICY "Exact sales write update" ON public.closure_sales AS RESTRICTIVE FOR UPDATE TO authenticated
  USING ((select public.has_permission((select auth.uid()),'sales.create')) OR (select public.has_permission((select auth.uid()),'sales.edit')));
CREATE POLICY "Exact sales write delete" ON public.closure_sales AS RESTRICTIVE FOR DELETE TO authenticated
  USING ((select public.has_permission((select auth.uid()),'sales.create')) OR (select public.has_permission((select auth.uid()),'sales.edit')));
CREATE POLICY "Exact sales write insert" ON public.closure_payments AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK ((select public.has_permission((select auth.uid()),'sales.create')) OR (select public.has_permission((select auth.uid()),'sales.edit')));
CREATE POLICY "Exact sales write update" ON public.closure_payments AS RESTRICTIVE FOR UPDATE TO authenticated
  USING ((select public.has_permission((select auth.uid()),'sales.create')) OR (select public.has_permission((select auth.uid()),'sales.edit')));
CREATE POLICY "Exact sales write delete" ON public.closure_payments AS RESTRICTIVE FOR DELETE TO authenticated
  USING ((select public.has_permission((select auth.uid()),'sales.create')) OR (select public.has_permission((select auth.uid()),'sales.edit')));

-- 2. Prix imposé (trigger SECURITY INVOKER : ne s'applique qu'aux écritures directes, pas aux RPC serveur)
CREATE OR REPLACE FUNCTION public.closure_sales_price_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $fn$
DECLARE v_date date; v_tenant uuid; v_country uuid; v_product uuid; v_price numeric;
BEGIN
  IF current_user <> 'authenticated' OR public.has_permission(auth.uid(),'sales.edit') THEN RETURN NEW; END IF;
  SELECT closure_date, tenant_id, country_id INTO v_date, v_tenant, v_country FROM public.daily_closures WHERE id = NEW.closure_id;
  v_product := coalesce((SELECT product_id FROM public.nozzles WHERE id = NEW.nozzle_id), NEW.product_id);
  SELECT CASE WHEN lower(coalesce(p.code,'')||' '||coalesce(p.name,'')) ~ '(gas|ago|diesel)' THEN ps.gasoil_price ELSE ps.super_price END
    INTO v_price
    FROM public.price_structures ps, public.petroleum_products p
   WHERE p.id = v_product AND ps.tenant_id = v_tenant AND ps.country_id = v_country
     AND ps.is_active AND ps.effective_date <= v_date
   ORDER BY ps.effective_date DESC LIMIT 1;
  IF coalesce(v_price,0) > 0 THEN
    NEW.unit_price := v_price;
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.unit_price := OLD.unit_price;
  ELSE
    RAISE EXCEPTION 'Aucune structure de prix active à cette date : seul un utilisateur autorisé à modifier les ventes peut fixer le prix';
  END IF;
  RETURN NEW;
END $fn$;
CREATE TRIGGER closure_aa_price_guard BEFORE INSERT OR UPDATE ON public.closure_sales
  FOR EACH ROW EXECUTE FUNCTION public.closure_sales_price_guard();

-- 3. Référentiels unités / équipements : action exacte
CREATE POLICY "Exact action insert" ON public.units_of_measure AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK ((select public.has_permission((select auth.uid()),'stations.create')));
CREATE POLICY "Exact action update" ON public.units_of_measure AS RESTRICTIVE FOR UPDATE TO authenticated USING ((select public.has_permission((select auth.uid()),'stations.edit'))) WITH CHECK ((select public.has_permission((select auth.uid()),'stations.edit')));
CREATE POLICY "Exact action delete" ON public.units_of_measure AS RESTRICTIVE FOR DELETE TO authenticated USING ((select public.has_permission((select auth.uid()),'stations.delete')));
CREATE POLICY "Exact action insert" ON public.equipment_types AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK ((select public.has_permission((select auth.uid()),'stations.create')));
CREATE POLICY "Exact action update" ON public.equipment_types AS RESTRICTIVE FOR UPDATE TO authenticated USING ((select public.has_permission((select auth.uid()),'stations.edit'))) WITH CHECK ((select public.has_permission((select auth.uid()),'stations.edit')));
CREATE POLICY "Exact action delete" ON public.equipment_types AS RESTRICTIVE FOR DELETE TO authenticated USING ((select public.has_permission((select auth.uid()),'stations.delete')));

-- 4. Stock et appro : action exacte
CREATE POLICY "Exact action insert" ON public.stock_movements AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM unnest(ARRAY['stock.create','stock.administer']) c WHERE public.has_permission((select auth.uid()),c)));
CREATE POLICY "Exact action update" ON public.stock_movements AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM unnest(ARRAY['stock.edit','stock.validate','stock.administer']) c WHERE public.has_permission((select auth.uid()),c)));
CREATE POLICY "Exact action insert" ON public.supply_requests AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM unnest(ARRAY['supplies.create','supplies.edit','supplies.validate','supplies.administer']) c WHERE public.has_permission((select auth.uid()),c)));

-- 5. HSE : retrait d'équipement et sévérité des non-conformités
CREATE OR REPLACE FUNCTION public.hse_integrity_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $fn$
BEGIN
  IF current_user <> 'authenticated' OR coalesce(current_setting('hse.rpc', true), '') = '1' THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'hse_safety_items' THEN
    IF NEW.status = 'retired' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'retired')
       AND NOT public.has_permission(auth.uid(),'hse.manage') THEN
      RAISE EXCEPTION 'Retirer un équipement de sécurité nécessite la permission HSE – gérer';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.status = 'retired' AND NEW.status = 'retired'
       AND (NEW.expires_on IS DISTINCT FROM OLD.expires_on OR NEW.next_check_on IS DISTINCT FROM OLD.next_check_on)
       AND NOT public.has_permission(auth.uid(),'hse.manage') THEN
      RAISE EXCEPTION 'Équipement retiré : modification réservée à HSE – gérer';
    END IF;
  ELSIF TG_TABLE_NAME = 'hse_nonconformities' AND TG_OP = 'INSERT' THEN
    IF EXISTS (SELECT 1 FROM public.hse_checklist_items i WHERE i.id = NEW.item_id AND i.is_critical)
       OR EXISTS (SELECT 1 FROM public.hse_events e WHERE e.id = NEW.event_id AND e.severity = 'critical') THEN
      NEW.severity := 'critical';
    END IF;
  END IF;
  RETURN NEW;
END $fn$;
CREATE TRIGGER aa_integrity_guard BEFORE INSERT OR UPDATE ON public.hse_safety_items FOR EACH ROW EXECUTE FUNCTION public.hse_integrity_guard();
CREATE TRIGGER aa_integrity_guard BEFORE INSERT ON public.hse_nonconformities FOR EACH ROW EXECUTE FUNCTION public.hse_integrity_guard();

-- 6. Circuits : vérifier aussi le pays d'origine
DO $do$
DECLARE src text; dst text;
BEGIN
  src := pg_get_functiondef('public.workflow_save_definition(uuid,jsonb,jsonb)'::regprocedure);
  dst := replace(src, 's jsonb; i int := 0;', 's jsonb; i int := 0; v_old_country uuid;');
  dst := replace(dst,
    'IF v_id IS NOT NULL THEN SELECT tenant_id INTO v_tenant FROM public.workflow_definitions WHERE id=v_id; END IF;',
    'IF v_id IS NOT NULL THEN SELECT tenant_id, country_id INTO v_tenant, v_old_country FROM public.workflow_definitions WHERE id=v_id; IF NOT FOUND THEN RAISE EXCEPTION ''Circuit introuvable''; END IF; END IF;');
  dst := replace(dst,
    'PERFORM public.workflow_guard_scope(v_tenant, v_country, NULL);',
    'PERFORM public.workflow_guard_scope(v_tenant, v_country, NULL); IF v_id IS NOT NULL AND v_old_country IS DISTINCT FROM v_country THEN PERFORM public.workflow_guard_scope(v_tenant, v_old_country, NULL); END IF;');
  IF dst = src OR position('v_old_country, NULL' in dst) = 0 THEN RAISE EXCEPTION 'workflow_save_definition patch failed'; END IF;
  EXECUTE dst;

  src := pg_get_functiondef('public.workflow_acting_for(public.workflow_requests,uuid)'::regprocedure);
  dst := replace(src, 'IF _req.current_role_code IS NULL THEN RETURN NULL; END IF;',
    'IF _req.current_role_code IS NULL THEN RETURN NULL; END IF; IF auth.uid() IS NOT NULL AND _user IS DISTINCT FROM auth.uid() AND NOT public.is_platform_admin(auth.uid()) THEN RETURN NULL; END IF;');
  IF dst = src THEN RAISE EXCEPTION 'workflow_acting_for patch failed'; END IF;
  EXECUTE dst;
END $do$;

-- 7. Fonctions d'identité : réponse limitée à l'appelant
CREATE OR REPLACE FUNCTION public.shares_tenant_with(_user_id uuid, _other_user_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (auth.uid() IS NULL OR auth.uid() IN (_user_id, _other_user_id) OR public.is_platform_admin(auth.uid()))
    AND (public.is_platform_admin(_user_id)
      OR _user_id = _other_user_id
      OR (public.get_user_tenant(_user_id) IS NOT NULL
          AND public.get_user_tenant(_user_id) = public.get_user_tenant(_other_user_id)))
$function$;

-- 8. Modules : licence expirée / suspendue / résiliée => modules optionnels fermés ; pas de réponse sur une autre société
CREATE OR REPLACE FUNCTION public.tenant_license_readable(_tenant_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT coalesce((
    SELECT public.license_effective_status(l.status, l.expiration_date, l.grace_period_days) NOT IN ('expired','suspended','terminated')
      FROM public.licenses l WHERE l.tenant_id = _tenant_id AND l.status <> 'draft'
     ORDER BY l.created_at DESC LIMIT 1), true)
$function$;
REVOKE EXECUTE ON FUNCTION public.tenant_license_readable(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tenant_license_readable(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.is_module_enabled(_tenant_id uuid, _country_id uuid, _module_key text)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT
    (
      auth.uid() IS NULL
      OR public.is_platform_admin(auth.uid())
      OR public.get_user_tenant(auth.uid()) = _tenant_id
      OR EXISTS (SELECT 1 FROM public.b2b_portal_users bu WHERE bu.user_id = auth.uid() AND bu.tenant_id = _tenant_id AND bu.active)
    )
    AND (
      EXISTS (SELECT 1 FROM public.modules m WHERE m.key = _module_key AND m.is_core)
      OR (
        public.tenant_license_readable(_tenant_id)
        AND (
          NOT EXISTS (SELECT 1 FROM public.tenant_license_limits(_tenant_id))
          OR EXISTS (SELECT 1 FROM public.tenant_license_limits(_tenant_id) t
                     JOIN public.license_modules lm ON lm.plan_id = t.plan_id AND lm.module_key = _module_key)
        )
      )
    )
    AND COALESCE(
      (SELECT cm.is_enabled FROM public.country_modules cm
        WHERE cm.tenant_id = _tenant_id AND cm.country_id = _country_id AND cm.module_key = _module_key),
      (SELECT tm.is_enabled FROM public.tenant_modules tm
        WHERE tm.tenant_id = _tenant_id AND tm.module_key = _module_key),
      true)
$function$;

-- 9. Lecture : permission de consultation + module logistique
CREATE POLICY "Granular read" ON public.depot_lifting_events AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((select public.has_permission((select auth.uid()),'lifting_orders.view')));

CREATE POLICY "Granular read" ON public.logistics_discharges AS RESTRICTIVE FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM unnest(ARRAY['depotages.view','supplies.view','delivery_notes.view','transport.view','index_entries.view','index_entries.create','stock.view','three_stocks.view','station_provision.view','station_tracking.view','logistics_dashboard.view','synthesis.view','manager_accounts.view','account_closings.view','reconciliation.view','b2b.view','pro_suite.view','lifting_orders.view','perequation.view']) c WHERE public.has_permission((select auth.uid()),c)));
CREATE POLICY "Module gate read" ON public.logistics_discharges AS RESTRICTIVE FOR SELECT TO authenticated
  USING (public.is_module_enabled(tenant_id, country_id, 'livraisons'));

CREATE POLICY "Granular read" ON public.logistics_discharge_reversals AS RESTRICTIVE FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM unnest(ARRAY['depotages.view','supplies.view','index_entries.view','stock.view','synthesis.view','reconciliation.view']) c WHERE public.has_permission((select auth.uid()),c)));
CREATE POLICY "Module gate read" ON public.logistics_discharge_reversals AS RESTRICTIVE FOR SELECT TO authenticated
  USING (public.is_module_enabled(tenant_id, country_id, 'livraisons'));

CREATE POLICY "Granular read" ON public.logistics_load_deliveries AS RESTRICTIVE FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM unnest(ARRAY['depotages.view','supplies.view','delivery_notes.view','transport.view','b2b.view','station_provision.view','station_tracking.view','three_stocks.view','logistics_dashboard.view','pro_suite.view','perequation.view']) c WHERE public.has_permission((select auth.uid()),c)));
CREATE POLICY "Module gate read" ON public.logistics_load_deliveries AS RESTRICTIVE FOR SELECT TO authenticated
  USING (public.is_module_enabled(tenant_id, country_id, 'livraisons'));

CREATE POLICY "Module gate read" ON public.logistics_delivery_notes AS RESTRICTIVE FOR SELECT TO authenticated
  USING (public.is_module_enabled(tenant_id, country_id, 'livraisons'));

CREATE POLICY "Granular read" ON public.logistics_trip_loads AS RESTRICTIVE FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM unnest(ARRAY['loading_tracking.view','transport.view','supplies.view','lifting_orders.view','delivery_notes.view','depotages.view','station_provision.view','station_tracking.view','three_stocks.view','logistics_dashboard.view','logistics_map.view','b2b.view','pro_suite.view','perequation.view','synthesis.view','manager_accounts.view','account_closings.view']) c WHERE public.has_permission((select auth.uid()),c)));