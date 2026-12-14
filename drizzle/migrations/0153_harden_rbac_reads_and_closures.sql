
-- 1. Anti-escalade RBAC
CREATE OR REPLACE FUNCTION public.rbac_self_escalation_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; uid uuid := auth.uid();
BEGIN
  IF uid IS NULL OR public.is_platform_admin(uid) THEN
    RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
  END IF;
  IF TG_TABLE_NAME = 'user_role_assignments' THEN
    IF (TG_OP <> 'INSERT' AND OLD.user_id = uid) OR (TG_OP <> 'DELETE' AND NEW.user_id = uid) THEN
      RAISE EXCEPTION 'Vous ne pouvez pas modifier vos propres rôles : demandez à un autre administrateur';
    END IF;
  ELSE
    r := CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
    IF EXISTS (SELECT 1 FROM public.user_role_assignments a WHERE a.user_id = uid AND a.role_id = r.role_id) THEN
      RAISE EXCEPTION 'Vous ne pouvez pas modifier les permissions d''un rôle que vous détenez';
    END IF;
    IF TG_OP <> 'DELETE' AND NOT EXISTS (
      SELECT 1 FROM public.user_role_assignments a JOIN public.role_permissions rp ON rp.role_id = a.role_id
      WHERE a.user_id = uid AND rp.permission_id = NEW.permission_id) THEN
      RAISE EXCEPTION 'Vous ne pouvez pas accorder une permission que vous ne détenez pas';
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
REVOKE EXECUTE ON FUNCTION public.rbac_self_escalation_guard() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS rbac_self_escalation_guard ON public.user_role_assignments;
CREATE TRIGGER rbac_self_escalation_guard BEFORE INSERT OR UPDATE OR DELETE ON public.user_role_assignments
  FOR EACH ROW EXECUTE FUNCTION public.rbac_self_escalation_guard();
DROP TRIGGER IF EXISTS rbac_self_escalation_guard ON public.role_permissions;
CREATE TRIGGER rbac_self_escalation_guard BEFORE INSERT OR UPDATE OR DELETE ON public.role_permissions
  FOR EACH ROW EXECUTE FUNCTION public.rbac_self_escalation_guard();

-- 2. Rôle d'approbation : rôle système ou rôle du tenant non modifié par l'approbateur lui-même
CREATE OR REPLACE FUNCTION public.workflow_user_has_role(_user uuid, _tenant uuid, _country uuid, _role text)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
 SELECT public.can_access_tenant_country(_user,_tenant,_country)
  AND EXISTS (SELECT 1 FROM public.user_role_assignments a JOIN public.roles r ON r.id=a.role_id
     WHERE a.user_id=_user AND a.tenant_id=_tenant AND r.code=_role
       AND (r.is_system OR r.tenant_id IS NULL OR r.tenant_id=_tenant)
       AND NOT EXISTS (SELECT 1 FROM public.roles r2 WHERE r2.code=_role AND r2.id<>r.id
                       AND (r2.tenant_id IS NULL OR r2.is_system)))
  AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id=_user AND p.is_active) $$;

-- 3. Clôtures : double contrôle pour toute clôture non issue des index validés
CREATE OR REPLACE FUNCTION public.closure_payments_four_eyes()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.status = 'validated' AND OLD.status = 'submitted'
     AND COALESCE(NEW.source,'') <> 'index'
     AND auth.uid() IS NOT NULL
     AND (NEW.created_by = auth.uid() OR NEW.submitted_by = auth.uid()
          OR EXISTS (SELECT 1 FROM public.closure_events WHERE closure_id = NEW.id AND author_id = auth.uid()
                     AND action NOT IN ('validate','reject','reopen')))
  THEN
    RAISE EXCEPTION 'Clôture saisie manuellement : le validateur ne doit pas avoir participé à la saisie';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.closure_sales_index_continuity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE d date; st uuid; prev numeric;
BEGIN
  IF auth.uid() IS NULL OR NEW.volume_mode IS DISTINCT FROM 'index' OR NEW.nozzle_id IS NULL THEN RETURN NEW; END IF;
  SELECT closure_date, station_id INTO d, st FROM public.daily_closures WHERE id = NEW.closure_id;
  SELECT cs.index_end INTO prev FROM public.closure_sales cs JOIN public.daily_closures c ON c.id = cs.closure_id
   WHERE cs.nozzle_id = NEW.nozzle_id AND c.station_id = st AND c.closure_date < d
     AND c.status = 'validated' AND cs.index_end IS NOT NULL
   ORDER BY c.closure_date DESC LIMIT 1;
  IF prev IS NOT NULL AND NEW.index_start <> prev THEN
    RAISE EXCEPTION 'L''index de début (%) doit reprendre l''index de fin validé précédent (%)', NEW.index_start, prev;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.closure_sales_index_continuity() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS closure_sales_index_continuity ON public.closure_sales;
CREATE TRIGGER closure_sales_index_continuity BEFORE INSERT OR UPDATE OF index_start, index_end, nozzle_id, volume_mode
  ON public.closure_sales FOR EACH ROW EXECUTE FUNCTION public.closure_sales_index_continuity();

-- 4. Lectures soumises aux permissions
DROP POLICY IF EXISTS "Sales read permission" ON public.closure_sales;
CREATE POLICY "Sales read permission" ON public.closure_sales AS RESTRICTIVE FOR SELECT TO authenticated
  USING (public.has_permission((SELECT auth.uid()),'sales.view') OR public.has_permission((SELECT auth.uid()),'periodic_reports.view')
      OR public.has_permission((SELECT auth.uid()),'reports.view') OR public.has_permission((SELECT auth.uid()),'dashboard.view')
      OR public.has_permission((SELECT auth.uid()),'bi.view'));

DROP POLICY IF EXISTS "Perequation read permission" ON public.perequation_entries;
CREATE POLICY "Perequation read permission" ON public.perequation_entries AS RESTRICTIVE FOR SELECT TO authenticated
  USING (public.has_permission((SELECT auth.uid()),'perequation.view'));
DROP POLICY IF EXISTS "Perequation read permission" ON public.perequation_rates;
CREATE POLICY "Perequation read permission" ON public.perequation_rates AS RESTRICTIVE FOR SELECT TO authenticated
  USING (public.has_permission((SELECT auth.uid()),'perequation.view'));
DROP POLICY IF EXISTS "Perequation read permission" ON public.perequation_zones;
CREATE POLICY "Perequation read permission" ON public.perequation_zones AS RESTRICTIVE FOR SELECT TO authenticated
  USING (public.has_permission((SELECT auth.uid()),'perequation.view'));

DROP POLICY IF EXISTS "Users can view profiles" ON public.profiles;
CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.tenant_member_names(_tenant uuid)
RETURNS TABLE(user_id uuid, full_name text, is_active boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT p.user_id, p.full_name, p.is_active FROM public.profiles p
  WHERE p.tenant_id = _tenant AND auth.uid() IS NOT NULL
    AND (public.is_platform_admin(auth.uid()) OR public.get_user_tenant(auth.uid()) = _tenant)
  ORDER BY p.full_name $$;
REVOKE EXECUTE ON FUNCTION public.tenant_member_names(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tenant_member_names(uuid) TO authenticated;
