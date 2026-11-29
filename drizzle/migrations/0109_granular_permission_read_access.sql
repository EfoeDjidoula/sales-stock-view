ALTER TABLE public.permissions ADD COLUMN IF NOT EXISTS help_text text;
UPDATE public.permissions SET prerequisites=ARRAY['supplies.validate'],help_text='Droit commun de validation des approvisionnements requis ; les règles de signature restent applicables.' WHERE code IN ('delivery_notes.generate','delivery_notes.assign');
UPDATE public.permissions SET prerequisites=ARRAY['supplies.view','depotages.view'],help_text='BL du périmètre autorisé, y compris les BL de la station affectée au gérant.' WHERE code='delivery_notes.view';
INSERT INTO public.role_permissions(role_id,permission_id) SELECT DISTINCT rp.role_id,p.id FROM public.permissions p JOIN public.permissions source ON source.code='depotages.view' JOIN public.role_permissions rp ON rp.permission_id=source.id WHERE p.code='delivery_notes.view' ON CONFLICT DO NOTHING;
DO $$ DECLARE r record; def text; BEGIN
-- New subdomain guards replace the redundant parent CRUD guards; common write/module/scope guards remain.
FOR r IN SELECT DISTINCT tablename FROM pg_policies WHERE schemaname='public' AND policyname='Granular action insert' LOOP EXECUTE format('DROP POLICY IF EXISTS "Exact action insert" ON public.%I',r.tablename); EXECUTE format('DROP POLICY IF EXISTS "Exact action update" ON public.%I',r.tablename); EXECUTE format('DROP POLICY IF EXISTS "Exact action delete" ON public.%I',r.tablename); END LOOP;
FOR r IN SELECT * FROM (VALUES
('maintenance_assets',ARRAY['maintenance_assets.view','maintenance_plans.view','maintenance_work_orders.view','maintenance_alerts.view']),
('maintenance_plans',ARRAY['maintenance_plans.view','maintenance_alerts.view']),
('maintenance_work_orders',ARRAY['maintenance_work_orders.view','maintenance_assets.view','maintenance_alerts.view']),
('maintenance_parts',ARRAY['maintenance_work_orders.view']),
('hse_inspections',ARRAY['hse_inspections.view','hse_scores.view']),
('hse_inspection_answers',ARRAY['hse_inspections.view','hse_scores.view']),
('hse_events',ARRAY['hse_events.view','hse_scores.view']),
('hse_nonconformities',ARRAY['hse_nonconformities.view','hse_scores.view','hse_inspections.view']),
('hse_safety_items',ARRAY['hse_safety.view','hse_scores.view']),
('hse_checklists',ARRAY['hse_checklists.view','hse_inspections.view','hse_scores.view']),
('hse_checklist_items',ARRAY['hse_checklists.view','hse_inspections.view','hse_scores.view']),
('hse_agents',ARRAY['hse_agents.view','hse_inspections.view','hse_nonconformities.view','hse_events.view']),
('logistics_documents',ARRAY['vehicle_documents.view','lifting_orders.view','transport.view']),
('logistics_seals',ARRAY['seals.view','transport.view']),
('logistics_delivery_notes',ARRAY['delivery_notes.view','depotages.view','transport.view']),
('account_closings',ARRAY['account_closings.view','manager_accounts.view','ecap_recaps.view','inventory_sheets.view','network_sales.view'])
) x(tbl,codes) LOOP EXECUTE format('CREATE POLICY "Granular read" ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM unnest(%L::text[]) code WHERE public.has_permission((select auth.uid()),code)))',r.tbl,r.codes); END LOOP;
SELECT pg_get_functiondef('public.logistics_bl_overview(uuid,uuid,integer)'::regprocedure) INTO def;
EXECUTE regexp_replace(def,'\mBEGIN\M','BEGIN PERFORM public.rbac_require_permission(''delivery_notes.view'');','i');
END $$;
