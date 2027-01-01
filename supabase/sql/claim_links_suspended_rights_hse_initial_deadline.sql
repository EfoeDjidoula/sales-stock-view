-- 1. A suspended account holds no permission, even with a session token issued before the suspension.
CREATE OR REPLACE FUNCTION public.has_permission_impl(_user_id uuid, _permission_code text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT (
    public.is_platform_admin(_user_id)
    OR EXISTS (
      SELECT 1
      FROM public.user_role_assignments ura
      JOIN public.role_permissions rp ON rp.role_id = ura.role_id
      JOIN public.permissions p ON p.id = rp.permission_id
      WHERE ura.user_id = _user_id
        AND p.code = _permission_code
    )
  )
  AND NOT EXISTS (SELECT 1 FROM public.profiles s WHERE s.user_id = _user_id AND s.is_active = false)
  AND (
    auth.uid() IS NULL
    OR _user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid())
    OR (
      EXISTS (SELECT 1 FROM public.user_roles me WHERE me.user_id = auth.uid() AND me.role = 'admin'::app_role)
      AND EXISTS (
        SELECT 1 FROM public.profiles a JOIN public.profiles b ON a.tenant_id = b.tenant_id
        WHERE a.user_id = auth.uid() AND b.user_id = _user_id AND a.tenant_id IS NOT NULL
      )
    )
  )
$function$;

-- 2. Perequation lines: the link to a claim is written only by perequation_claim_action
--    (SECURITY DEFINER, so not running as an API role). Claimed lines are frozen for direct writes.
CREATE OR REPLACE FUNCTION public.perequation_entry_claim_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN COALESCE(NEW, OLD); END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.claim_id IS NOT NULL OR NEW.status = 'claimed' THEN
      RAISE EXCEPTION 'Rattachement à une réclamation uniquement via le workflow des réclamations';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.claim_id IS NOT NULL THEN
    IF TG_OP = 'DELETE'
       OR (to_jsonb(NEW) - 'notes' - 'updated_at' - 'user_id') IS DISTINCT FROM (to_jsonb(OLD) - 'notes' - 'updated_at' - 'user_id') THEN
      RAISE EXCEPTION 'Ligne rattachée à une réclamation : modification uniquement via le workflow des réclamations';
    END IF;
    RETURN COALESCE(NEW, OLD);
  END IF;
  IF TG_OP = 'UPDATE' AND (NEW.claim_id IS NOT NULL OR NEW.status = 'claimed') THEN
    RAISE EXCEPTION 'Rattachement à une réclamation uniquement via le workflow des réclamations';
  END IF;
  RETURN COALESCE(NEW, OLD);
END $function$;

DROP TRIGGER IF EXISTS claim_guard ON public.perequation_entries;
CREATE TRIGGER claim_guard BEFORE INSERT OR UPDATE OR DELETE ON public.perequation_entries
  FOR EACH ROW EXECUTE FUNCTION public.perequation_entry_claim_guard();

-- 3. HSE: the first deadline of a corrective action is bounded by its severity unless the caller manages HSE.
CREATE OR REPLACE FUNCTION public.hse_nc_max_days(_severity text)
 RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $function$ SELECT CASE _severity WHEN 'critical' THEN 7 WHEN 'major' THEN 15 ELSE 30 END $function$;

CREATE OR REPLACE FUNCTION public.hse_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _limit date; _manager boolean;
BEGIN
  IF coalesce(current_setting('hse.rpc', true), '') = '1' THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'hse_inspections' THEN
    IF TG_OP = 'INSERT' THEN NEW.status := 'draft'; NEW.score := NULL; NEW.validated_by := NULL; NEW.validated_at := NULL; NEW.submitted_by := NULL; NEW.submitted_at := NULL;
      IF auth.uid() IS NOT NULL THEN NEW.created_by := auth.uid(); END IF;
    ELSIF OLD.status <> 'draft' THEN RAISE EXCEPTION 'Inspection verrouillée (statut %)', OLD.status;
    ELSIF NEW.status <> OLD.status OR NEW.score IS DISTINCT FROM OLD.score OR NEW.validated_by IS DISTINCT FROM OLD.validated_by THEN RAISE EXCEPTION 'Changement de statut uniquement via le workflow';
    ELSE
      NEW.created_by := OLD.created_by; NEW.submitted_by := OLD.submitted_by; NEW.submitted_at := OLD.submitted_at; NEW.validated_at := OLD.validated_at;
    END IF;
  ELSIF TG_TABLE_NAME = 'hse_nonconformities' THEN
    _manager := auth.uid() IS NULL OR public.is_platform_admin(auth.uid()) OR public.has_permission(auth.uid(), 'hse.manage');
    IF TG_OP = 'INSERT' THEN NEW.status := 'open'; NEW.closed_by := NULL; NEW.closed_at := NULL; NEW.closure_proof := NULL; NEW.closure_attachment := NULL;
      NEW.closure_submitted_by := NULL; NEW.closure_submitted_at := NULL;
      IF auth.uid() IS NOT NULL THEN NEW.created_by := auth.uid(); END IF;
      IF NOT _manager THEN
        _limit := CURRENT_DATE + public.hse_nc_max_days(NEW.severity);
        IF NEW.due_on IS NULL THEN NEW.due_on := _limit;
        ELSIF NEW.due_on > _limit THEN
          RAISE EXCEPTION 'Échéance au-delà du délai maximal (% jours) : réservée au responsable HSE', public.hse_nc_max_days(NEW.severity);
        END IF;
      END IF;
    ELSIF OLD.status = 'closed' THEN RAISE EXCEPTION 'Non-conformité close : réouverture via le workflow';
    ELSIF NEW.status <> OLD.status OR NEW.closed_by IS DISTINCT FROM OLD.closed_by OR NEW.closure_proof IS DISTINCT FROM OLD.closure_proof OR NEW.severity <> OLD.severity THEN RAISE EXCEPTION 'Changement de statut uniquement via le workflow';
    ELSE
      NEW.created_by := OLD.created_by; NEW.closure_submitted_by := OLD.closure_submitted_by;
      NEW.closure_submitted_at := OLD.closure_submitted_at; NEW.closed_at := OLD.closed_at;
      IF OLD.due_on IS NOT NULL AND (NEW.due_on IS NULL OR NEW.due_on > OLD.due_on) AND auth.uid() IS NOT NULL THEN
        IF NOT _manager THEN
          RAISE EXCEPTION 'Report d''échéance réservé au responsable HSE';
        END IF;
        INSERT INTO public.hse_history (tenant_id, country_id, entity_type, entity_id, action, comment, details, actor_id)
        VALUES (OLD.tenant_id, OLD.country_id, 'nonconformity', OLD.id, 'due_date_change', 'Report d''échéance',
                jsonb_build_object('from', OLD.due_on, 'to', NEW.due_on), auth.uid());
      ELSIF OLD.due_on IS NULL AND NEW.due_on IS NOT NULL AND NOT _manager
            AND NEW.due_on > OLD.created_at::date + public.hse_nc_max_days(OLD.severity) THEN
        RAISE EXCEPTION 'Échéance au-delà du délai maximal (% jours) : réservée au responsable HSE', public.hse_nc_max_days(OLD.severity);
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $function$;
