-- 1. Permission-gated reads -------------------------------------------------
CREATE POLICY "Granular read" ON public.reconciliations AS RESTRICTIVE FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM unnest('{reconciliation.view,dashboard.view,bi.view,reports.view,periodic_reports.view}'::text[]) code(code)
               WHERE public.has_permission((SELECT auth.uid()), code.code)));

CREATE POLICY "Granular read" ON public.daily_closures AS RESTRICTIVE FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM unnest('{sales.view,dashboard.view,bi.view,reports.view,periodic_reports.view,pro_suite.view,index_entries.view}'::text[]) code(code)
               WHERE public.has_permission((SELECT auth.uid()), code.code)));

CREATE POLICY "Granular read" ON public.account_closing_events AS RESTRICTIVE FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM unnest('{account_closings.view,manager_accounts.view,ecap_recaps.view,inventory_sheets.view,network_sales.view}'::text[]) code(code)
               WHERE public.has_permission((SELECT auth.uid()), code.code)));

CREATE POLICY "Granular read" ON public.logistics_cmr_signatures AS RESTRICTIVE FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM unnest('{ecmr.view,ecmr.sign_shipper,ecmr.sign_driver,ecmr.sign_consignee}'::text[]) code(code)
               WHERE public.has_permission((SELECT auth.uid()), code.code)));

CREATE POLICY "Granular read" ON public.logistics_carriers AS RESTRICTIVE FOR SELECT TO authenticated
USING (public.has_permission((SELECT auth.uid()), 'carriers.view'));

CREATE POLICY "Granular read" ON public.hse_history AS RESTRICTIVE FOR SELECT TO authenticated
USING (public.has_permission((SELECT auth.uid()), 'hse.manage')
   OR (entity_type = 'event' AND public.has_permission((SELECT auth.uid()), 'hse_events.view'))
   OR (entity_type = 'inspection' AND public.has_permission((SELECT auth.uid()), 'hse_inspections.view'))
   OR (entity_type = 'nonconformity' AND public.has_permission((SELECT auth.uid()), 'hse_nonconformities.view')));

DROP POLICY IF EXISTS "Tenant members read invoices" ON public.contract_invoices;

-- 2. Server-pinned ownership / authorship -----------------------------------
CREATE OR REPLACE FUNCTION public.pin_record_owner() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN NEW.user_id := OLD.user_id; END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.pin_record_creator() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF auth.uid() IS NOT NULL THEN NEW.created_by := auth.uid(); END IF;
  ELSIF auth.uid() IS NOT NULL THEN
    NEW.created_by := OLD.created_by;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER pin_owner BEFORE UPDATE ON public.trucks FOR EACH ROW EXECUTE FUNCTION public.pin_record_owner();
CREATE TRIGGER pin_owner BEFORE UPDATE ON public.suppliers FOR EACH ROW EXECUTE FUNCTION public.pin_record_owner();
CREATE TRIGGER pin_owner BEFORE UPDATE ON public.price_structures FOR EACH ROW EXECUTE FUNCTION public.pin_record_owner();
CREATE TRIGGER pin_owner BEFORE UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION public.pin_record_owner();
CREATE TRIGGER pin_creator BEFORE INSERT OR UPDATE ON public.fiscal_years FOR EACH ROW EXECUTE FUNCTION public.pin_record_creator();
CREATE TRIGGER pin_creator BEFORE INSERT OR UPDATE ON public.hse_events FOR EACH ROW EXECUTE FUNCTION public.pin_record_creator();

-- 3. Deactivated users cannot edit their profile ----------------------------
CREATE OR REPLACE FUNCTION public.protect_profile_scope()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR public.is_platform_admin(auth.uid()) THEN RETURN NEW; END IF;
  IF OLD.user_id = auth.uid() AND OLD.is_active IS NOT TRUE THEN
    RAISE EXCEPTION 'Compte désactivé : modification du profil non autorisée';
  END IF;
  IF (NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
      OR NEW.country_id IS DISTINCT FROM OLD.country_id
      OR NEW.is_active IS DISTINCT FROM OLD.is_active)
     AND NOT (public.has_permission(auth.uid(), 'users.administer') AND NEW.user_id <> auth.uid()
              AND NEW.tenant_id = OLD.tenant_id) THEN
    RAISE EXCEPTION 'Modification du rattachement société/pays/statut non autorisée';
  END IF;
  RETURN NEW;
END $function$;

-- 4. Stock: direct entries need validation, transfer receipts need their exit
CREATE UNIQUE INDEX IF NOT EXISTS stock_movements_one_transfer_in
  ON public.stock_movements (transfer_id) WHERE movement_type = 'transfer_in' AND transfer_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.stock_movement_direct_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  -- Only writes made directly by a signed-in user; server procedures run as their owner.
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF NEW.movement_type = 'entry'
     AND NOT (public.is_platform_admin(auth.uid()) OR public.has_permission(auth.uid(), 'stock.validate')) THEN
    NEW.status := 'pending'; NEW.validated_by := NULL; NEW.validated_at := NULL;
  ELSIF NEW.movement_type = 'transfer_in' THEN
    IF NEW.transfer_id IS NULL OR NOT EXISTS (
         SELECT 1 FROM public.stock_movements o
         WHERE o.transfer_id = NEW.transfer_id AND o.movement_type = 'transfer_out' AND o.status = 'validated'
           AND o.tenant_id = NEW.tenant_id AND o.country_id = NEW.country_id
           AND o.product_id = NEW.product_id AND o.quantity = NEW.quantity AND o.requested_by = auth.uid()) THEN
      RAISE EXCEPTION 'Réception de transfert refusée : aucune sortie de transfert correspondante';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_stock_movement_direct BEFORE INSERT ON public.stock_movements
FOR EACH ROW EXECUTE FUNCTION public.stock_movement_direct_guard();

-- 5. Closures: station attachment + author of each line + four eyes ---------
ALTER TABLE public.closure_payments ADD COLUMN IF NOT EXISTS entered_by uuid;
ALTER TABLE public.closure_sales ADD COLUMN IF NOT EXISTS entered_by uuid;

CREATE OR REPLACE FUNCTION public.closure_line_station_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE st uuid; cid uuid;
BEGIN
  IF TG_OP <> 'DELETE' AND auth.uid() IS NOT NULL THEN NEW.entered_by := auth.uid(); END IF;
  IF current_user IN ('authenticated','anon') THEN
    cid := CASE WHEN TG_OP = 'DELETE' THEN OLD.closure_id ELSE NEW.closure_id END;
    SELECT station_id INTO st FROM public.daily_closures WHERE id = cid;
    IF st IS NULL THEN RAISE EXCEPTION 'Clôture introuvable ou non autorisée'; END IF;
    IF NOT (public.is_platform_admin(auth.uid()) OR public.can_write_station(auth.uid(), st)) THEN
      RAISE EXCEPTION 'Saisie refusée : vous n''êtes pas rattaché à cette station';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER closure_a_station_guard BEFORE INSERT OR UPDATE OR DELETE ON public.closure_sales
FOR EACH ROW EXECUTE FUNCTION public.closure_line_station_guard();
CREATE TRIGGER closure_a_station_guard BEFORE INSERT OR UPDATE OR DELETE ON public.closure_payments
FOR EACH ROW EXECUTE FUNCTION public.closure_line_station_guard();

CREATE OR REPLACE FUNCTION public.closure_payments_four_eyes()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.status = 'validated' AND OLD.status = 'submitted'
     AND COALESCE(NEW.source,'') <> 'index'
     AND auth.uid() IS NOT NULL
     AND (NEW.created_by = auth.uid() OR NEW.submitted_by = auth.uid()
          OR EXISTS (SELECT 1 FROM public.closure_events WHERE closure_id = NEW.id AND author_id = auth.uid()
                     AND action NOT IN ('validate','reject','reopen'))
          OR EXISTS (SELECT 1 FROM public.closure_payments WHERE closure_id = NEW.id AND entered_by = auth.uid())
          OR EXISTS (SELECT 1 FROM public.closure_sales WHERE closure_id = NEW.id AND entered_by = auth.uid()))
  THEN
    RAISE EXCEPTION 'Clôture saisie manuellement : le validateur ne doit pas avoir participé à la saisie';
  END IF;
  RETURN NEW;
END $function$;

-- 6. HSE: an answer must belong to the inspection's checklist ---------------
CREATE OR REPLACE FUNCTION public.hse_answer_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE st text; cl uuid;
BEGIN
  SELECT status, checklist_id INTO st, cl FROM hse_inspections WHERE id = NEW.inspection_id;
  IF st IS DISTINCT FROM 'draft' THEN RAISE EXCEPTION 'Inspection verrouillée : réponses non modifiables'; END IF;
  IF NOT EXISTS (SELECT 1 FROM hse_checklist_items i WHERE i.id = NEW.item_id AND i.checklist_id = cl) THEN
    RAISE EXCEPTION 'Ce point de contrôle n''appartient pas à la grille de cette inspection';
  END IF;
  RETURN NEW;
END $function$;