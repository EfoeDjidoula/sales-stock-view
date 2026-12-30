-- 1. Suspended accounts cannot edit their own profile (policy level, in addition to protect_profile_scope).
DROP POLICY IF EXISTS "Active account for own profile update" ON public.profiles;
CREATE POLICY "Active account for own profile update" ON public.profiles
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (user_id <> (SELECT auth.uid()) OR is_active IS TRUE)
  WITH CHECK (user_id <> (SELECT auth.uid()) OR is_active IS TRUE);

-- 2. Price structures: permissive write policies bound to the caller's tenant and country.
DROP POLICY IF EXISTS "Managers or owner can insert price structures" ON public.price_structures;
DROP POLICY IF EXISTS "Managers or owner can update price structures" ON public.price_structures;
DROP POLICY IF EXISTS "Managers or owner can delete price structures" ON public.price_structures;

CREATE POLICY "Scoped managers insert price structures" ON public.price_structures
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND tenant_id IS NOT NULL AND country_id IS NOT NULL
    AND public.can_access_tenant_country(auth.uid(), tenant_id, country_id)
    AND (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'manager'::public.app_role))
  );

CREATE POLICY "Scoped managers update price structures" ON public.price_structures
  FOR UPDATE TO authenticated
  USING (
    tenant_id IS NOT NULL AND country_id IS NOT NULL
    AND public.can_access_tenant_country(auth.uid(), tenant_id, country_id)
    AND (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'manager'::public.app_role) OR auth.uid() = user_id)
  )
  WITH CHECK (
    tenant_id IS NOT NULL AND country_id IS NOT NULL
    AND public.can_access_tenant_country(auth.uid(), tenant_id, country_id)
    AND (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'manager'::public.app_role) OR auth.uid() = user_id)
  );

CREATE POLICY "Scoped managers delete price structures" ON public.price_structures
  FOR DELETE TO authenticated
  USING (
    tenant_id IS NOT NULL AND country_id IS NOT NULL
    AND public.can_access_tenant_country(auth.uid(), tenant_id, country_id)
    AND (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'manager'::public.app_role) OR auth.uid() = user_id)
  );

CREATE OR REPLACE FUNCTION public.price_structure_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $fn$
BEGIN
  IF NEW.super_price < 0 OR NEW.gasoil_price < 0 THEN
    RAISE EXCEPTION 'Prix négatif interdit dans une structure de prix';
  END IF;
  IF TG_OP = 'UPDATE' AND auth.uid() IS NOT NULL
     AND (NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR NEW.country_id IS DISTINCT FROM OLD.country_id) THEN
    RAISE EXCEPTION 'Changement de société ou de pays interdit pour une structure de prix';
  END IF;
  RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS price_structure_guard ON public.price_structures;
CREATE TRIGGER price_structure_guard BEFORE INSERT OR UPDATE ON public.price_structures
  FOR EACH ROW EXECUTE FUNCTION public.price_structure_guard();

-- 3. Perequation entries: the recorded author is immutable for signed-in callers.
DROP TRIGGER IF EXISTS pin_owner ON public.perequation_entries;
CREATE TRIGGER pin_owner BEFORE UPDATE ON public.perequation_entries
  FOR EACH ROW EXECUTE FUNCTION public.pin_record_owner();

-- 4. HSE: postponing or clearing an existing deadline needs hse.manage and is logged.
CREATE OR REPLACE FUNCTION public.hse_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF coalesce(current_setting('hse.rpc', true), '') = '1' THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'hse_inspections' THEN
    IF TG_OP = 'INSERT' THEN NEW.status := 'draft'; NEW.score := NULL; NEW.validated_by := NULL; NEW.validated_at := NULL; NEW.submitted_by := NULL; NEW.submitted_at := NULL;
    ELSIF OLD.status <> 'draft' THEN RAISE EXCEPTION 'Inspection verrouillée (statut %)', OLD.status;
    ELSIF NEW.status <> OLD.status OR NEW.score IS DISTINCT FROM OLD.score OR NEW.validated_by IS DISTINCT FROM OLD.validated_by THEN RAISE EXCEPTION 'Changement de statut uniquement via le workflow';
    END IF;
  ELSIF TG_TABLE_NAME = 'hse_nonconformities' THEN
    IF TG_OP = 'INSERT' THEN NEW.status := 'open'; NEW.closed_by := NULL; NEW.closed_at := NULL; NEW.closure_proof := NULL; NEW.closure_attachment := NULL;
    ELSIF OLD.status = 'closed' THEN RAISE EXCEPTION 'Non-conformité close : réouverture via le workflow';
    ELSIF NEW.status <> OLD.status OR NEW.closed_by IS DISTINCT FROM OLD.closed_by OR NEW.closure_proof IS DISTINCT FROM OLD.closure_proof OR NEW.severity <> OLD.severity THEN RAISE EXCEPTION 'Changement de statut uniquement via le workflow';
    ELSIF OLD.due_on IS NOT NULL AND (NEW.due_on IS NULL OR NEW.due_on > OLD.due_on) AND auth.uid() IS NOT NULL THEN
      IF NOT (public.is_platform_admin(auth.uid()) OR public.has_permission(auth.uid(), 'hse.manage')) THEN
        RAISE EXCEPTION 'Report d''échéance réservé au responsable HSE';
      END IF;
      INSERT INTO public.hse_history (tenant_id, country_id, entity_type, entity_id, action, comment, details, actor_id)
      VALUES (OLD.tenant_id, OLD.country_id, 'nonconformity', OLD.id, 'due_date_change', 'Report d''échéance',
              jsonb_build_object('from', OLD.due_on, 'to', NEW.due_on), auth.uid());
    END IF;
  END IF;
  RETURN NEW;
END $function$;