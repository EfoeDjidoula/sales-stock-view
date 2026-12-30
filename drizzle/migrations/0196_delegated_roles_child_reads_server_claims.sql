-- 1. Role assignment: nobody can hand out a role holding permissions they do not hold themselves.
CREATE OR REPLACE FUNCTION public.rbac_self_escalation_guard()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r record; uid uuid := auth.uid();
BEGIN
  IF uid IS NULL OR public.is_platform_admin(uid) THEN
    RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
  END IF;
  IF TG_TABLE_NAME = 'user_role_assignments' THEN
    IF (TG_OP <> 'INSERT' AND OLD.user_id = uid) OR (TG_OP <> 'DELETE' AND NEW.user_id = uid) THEN
      RAISE EXCEPTION 'Vous ne pouvez pas modifier vos propres rôles : demandez à un autre administrateur';
    END IF;
    IF TG_OP <> 'DELETE' AND EXISTS (
      SELECT 1 FROM public.role_permissions rp
      WHERE rp.role_id = NEW.role_id AND NOT EXISTS (
        SELECT 1 FROM public.user_role_assignments a JOIN public.role_permissions mine ON mine.role_id = a.role_id
        WHERE a.user_id = uid AND mine.permission_id = rp.permission_id)) THEN
      RAISE EXCEPTION 'Vous ne pouvez pas attribuer un rôle contenant des permissions que vous ne détenez pas';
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
END $function$;

-- 2. API key rotation: the replaced key stops working at once (no overlap window).
CREATE OR REPLACE FUNCTION public.api_key_rotate(_id uuid, _grace_hours integer DEFAULT 0)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE k api_keys; res jsonb;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'Accès refusé'; END IF;
  SELECT * INTO k FROM api_keys WHERE id=_id AND status='active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Clé introuvable ou révoquée'; END IF;
  res := public.api_key_create(k.tenant_id, k.name, k.integration, k.scopes, k.allowed_countries, k.rate_limit_per_minute, k.expires_at, k.id);
  UPDATE api_keys SET status='revoked', revoked_at=now(), revoked_by=auth.uid(), revoke_reason='Rotation',
                      expires_at = LEAST(coalesce(expires_at, 'infinity'), now()) WHERE id=_id;
  PERFORM public.log_audit_event('api_key.rotate','api_hub','api_key',_id::text,NULL,jsonb_build_object('new_key',res->>'id','grace_hours',0),NULL);
  RETURN res;
END $function$;

-- 3. Client portal: requests are readable only while the client account is active.
CREATE OR REPLACE FUNCTION public.b2b_portal_client_active(_client uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.b2b_portal_users bp
    JOIN public.clients c ON c.id = bp.client_id AND c.tenant_id = bp.tenant_id AND c.country_id = bp.country_id
    WHERE bp.user_id = auth.uid() AND bp.active AND bp.client_id = _client AND c.is_active)
$function$;
REVOKE ALL ON FUNCTION public.b2b_portal_client_active(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.b2b_portal_client_active(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Client or staff reads portal requests" ON public.b2b_portal_requests;
CREATE POLICY "Client or staff reads portal requests" ON public.b2b_portal_requests FOR SELECT TO authenticated
USING ((SELECT public.b2b_portal_client_active(client_id))
  OR (can_access_tenant_country(auth.uid(), tenant_id, country_id)
      AND (has_permission(auth.uid(), 'clients.view') OR is_platform_admin(auth.uid()))));

-- 4. Customer orders: same audience as the order screen (delivery-note access alone no longer reads orders).
DROP POLICY IF EXISTS "Customer order read" ON public.b2b_customer_orders;
CREATE POLICY "Customer order read" ON public.b2b_customer_orders FOR SELECT TO authenticated
USING (can_access_tenant_country((SELECT auth.uid()), tenant_id, country_id)
  AND is_module_enabled(tenant_id, country_id, 'commandes')
  AND ((SELECT has_permission((SELECT auth.uid()), 'orders.view'))
    OR (SELECT has_permission((SELECT auth.uid()), 'lifting_orders.view'))
    OR (SELECT has_permission((SELECT auth.uid()), 'b2b.view'))));

-- 5. Closure history and payments: same permissions as the closure itself.
DROP POLICY IF EXISTS "Granular read" ON public.closure_events;
CREATE POLICY "Granular read" ON public.closure_events AS RESTRICTIVE FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM unnest('{sales.view,dashboard.view,bi.view,reports.view,periodic_reports.view,pro_suite.view,index_entries.view}'::text[]) code
               WHERE has_permission((SELECT auth.uid()), code)));
DROP POLICY IF EXISTS "Granular read" ON public.closure_payments;
CREATE POLICY "Granular read" ON public.closure_payments AS RESTRICTIVE FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM unnest('{sales.view,dashboard.view,bi.view,reports.view,periodic_reports.view,pro_suite.view,index_entries.view}'::text[]) code
               WHERE has_permission((SELECT auth.uid()), code)));

-- 6. Perequation claims: amounts are computed by the server from the claimed lines.
CREATE OR REPLACE FUNCTION public.perequation_claim_action(_action text, _data jsonb)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); c record; cid uuid; nxt text; ids uuid[]; n int; tn uuid; cn uuid; yr text; seq int; amt numeric;
  vol numeric; prov numeric; coll numeric; missing int;
BEGIN
  IF _action = 'create' THEN
    tn := (_data->>'tenant_id')::uuid; cn := (_data->>'country_id')::uuid;
    IF NOT (can_access_tenant_country(uid, tn, cn) AND (is_platform_admin(uid) OR has_permission(uid,'perequation.edit'))) THEN RAISE EXCEPTION 'Droit perequation.edit requis'; END IF;
    IF NOT tenant_write_allowed(tn) THEN RAISE EXCEPTION 'Licence en lecture seule'; END IF;
    SELECT array_agg(DISTINCT (x)::uuid) INTO ids FROM jsonb_array_elements_text(_data->'entry_ids') x;
    IF ids IS NULL OR array_length(ids,1) = 0 THEN RAISE EXCEPTION 'Aucune ligne à réclamer'; END IF;
    PERFORM 1 FROM perequation_entries WHERE id = ANY(ids) FOR UPDATE;
    SELECT count(*), sum(e.quantity_liters),
           sum(round(greatest(e.quantity_liters,0) * greatest(coalesce(e.rate_per_liter,0),0))),
           sum(round(greatest(e.quantity_liters,0) * r.rate)),
           count(*) FILTER (WHERE r.rate IS NULL)
      INTO n, vol, prov, coll, missing
    FROM perequation_entries e
    LEFT JOIN LATERAL (
      SELECT (CASE WHEN e.product_type = 'gasoil' THEN el.v->>'gasoil' ELSE el.v->>'super' END)::numeric AS rate
      FROM (SELECT ps.elements FROM price_structures ps
            WHERE ps.tenant_id = tn AND ps.country_id = cn AND ps.is_active AND ps.effective_date <= e.delivery_date
            ORDER BY ps.effective_date DESC LIMIT 1) s,
           jsonb_array_elements(s.elements) WITH ORDINALITY el(v, pos)
      WHERE upper(btrim(translate(el.v->>'label','éèêëÉÈÊË','eeeeEEEE'))) LIKE 'PEREQUATION TRANSPORT%'
        AND (CASE WHEN e.product_type = 'gasoil' THEN el.v->>'gasoil' ELSE el.v->>'super' END) ~ '^\d+(\.\d+)?$'
      ORDER BY el.pos LIMIT 1) r ON true
    WHERE e.id = ANY(ids) AND e.tenant_id = tn AND e.country_id = cn AND e.status = 'pending' AND e.claim_id IS NULL;
    IF n <> array_length(ids,1) THEN RAISE EXCEPTION 'Certaines lignes sont déjà réclamées, reçues ou hors périmètre'; END IF;
    IF missing > 0 THEN RAISE EXCEPTION 'Taux de péréquation collectée introuvable dans la structure de prix pour % ligne(s)', missing; END IF;
    yr := to_char(current_date,'YYYY');
    SELECT COALESCE(max((regexp_match(number, '-(\d+)$'))[1]::int),0)+1 INTO seq FROM perequation_claims WHERE tenant_id = tn AND country_id = cn AND number LIKE 'RPQ-'||yr||'-%';
    INSERT INTO perequation_claims(tenant_id,country_id,number,period_from,period_to,lines_count,volume_liters,provision_amount,collected_amount,differential_amount,note,created_by)
    VALUES (tn,cn,'RPQ-'||yr||'-'||lpad(seq::text,4,'0'),(_data->>'period_from')::date,(_data->>'period_to')::date,n,
      vol, prov, coll, coll - prov, nullif(btrim(_data->>'note'),''),uid)
    RETURNING id INTO cid;
    UPDATE perequation_entries SET status='claimed', claim_id=cid WHERE id = ANY(ids);
    INSERT INTO perequation_claim_events(claim_id,tenant_id,country_id,action,to_status,data,author_id,author_name)
    VALUES (cid,tn,cn,'create','prepared',jsonb_build_object('lines',n),uid,(SELECT full_name FROM profiles WHERE user_id=uid));
    RETURN cid;
  END IF;

  SELECT * INTO c FROM perequation_claims WHERE id = (_data->>'id')::uuid FOR UPDATE;
  IF NOT FOUND OR NOT can_access_tenant_country(uid, c.tenant_id, c.country_id) THEN RAISE EXCEPTION 'Réclamation introuvable'; END IF;
  IF NOT (is_platform_admin(uid) OR has_permission(uid,'perequation.edit')) THEN RAISE EXCEPTION 'Droit perequation.edit requis'; END IF;
  IF NOT tenant_write_allowed(c.tenant_id) THEN RAISE EXCEPTION 'Licence en lecture seule'; END IF;
  nxt := CASE
    WHEN _action='submit' AND c.status='prepared' THEN 'submitted'
    WHEN _action='validate' AND c.status='submitted' THEN 'validated'
    WHEN _action='mandate' AND c.status='validated' THEN 'mandated'
    WHEN _action='settle' AND c.status IN ('validated','mandated') THEN 'settled'
    WHEN _action='cancel' AND c.status IN ('prepared','submitted','validated','mandated') THEN 'cancelled'
    ELSE NULL END;
  IF nxt IS NULL THEN RAISE EXCEPTION 'Action % impossible au statut %', _action, c.status; END IF;
  IF _action='cancel' AND COALESCE(btrim(_data->>'reason'),'')='' THEN RAISE EXCEPTION 'Un motif est obligatoire'; END IF;
  IF _action='settle' THEN
    amt := (_data->>'amount')::numeric;
    IF amt IS NULL OR amt < 0 THEN RAISE EXCEPTION 'Montant réglé invalide'; END IF;
    IF (_data->>'date') IS NULL OR (_data->>'date')::date > current_date THEN RAISE EXCEPTION 'Date de règlement invalide'; END IF;
    UPDATE perequation_claims SET settled_amount=amt, settled_date=(_data->>'date')::date, settlement_reference=nullif(btrim(_data->>'reference'),'') WHERE id=c.id;
    UPDATE perequation_entries SET status='received', received_date=(_data->>'date')::date WHERE claim_id=c.id;
  ELSIF _action='cancel' THEN
    UPDATE perequation_entries SET status='pending', claim_id=NULL WHERE claim_id=c.id;
  END IF;
  UPDATE perequation_claims SET status=nxt, updated_at=now() WHERE id=c.id;
  INSERT INTO perequation_claim_events(claim_id,tenant_id,country_id,action,from_status,to_status,reason,data,author_id,author_name)
  VALUES (c.id,c.tenant_id,c.country_id,_action,c.status,nxt,nullif(btrim(_data->>'reason'),''),
    COALESCE(_data - 'id' - 'reason','{}'::jsonb),uid,(SELECT full_name FROM profiles WHERE user_id=uid));
  RETURN c.id;
END $function$;

-- 7. HSE: authors and closure submitters are set by the server and cannot be rewritten.
CREATE OR REPLACE FUNCTION public.hse_guard()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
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
    IF TG_OP = 'INSERT' THEN NEW.status := 'open'; NEW.closed_by := NULL; NEW.closed_at := NULL; NEW.closure_proof := NULL; NEW.closure_attachment := NULL;
      NEW.closure_submitted_by := NULL; NEW.closure_submitted_at := NULL;
      IF auth.uid() IS NOT NULL THEN NEW.created_by := auth.uid(); END IF;
    ELSIF OLD.status = 'closed' THEN RAISE EXCEPTION 'Non-conformité close : réouverture via le workflow';
    ELSIF NEW.status <> OLD.status OR NEW.closed_by IS DISTINCT FROM OLD.closed_by OR NEW.closure_proof IS DISTINCT FROM OLD.closure_proof OR NEW.severity <> OLD.severity THEN RAISE EXCEPTION 'Changement de statut uniquement via le workflow';
    ELSE
      NEW.created_by := OLD.created_by; NEW.closure_submitted_by := OLD.closure_submitted_by;
      NEW.closure_submitted_at := OLD.closure_submitted_at; NEW.closed_at := OLD.closed_at;
      IF OLD.due_on IS NOT NULL AND (NEW.due_on IS NULL OR NEW.due_on > OLD.due_on) AND auth.uid() IS NOT NULL THEN
        IF NOT (public.is_platform_admin(auth.uid()) OR public.has_permission(auth.uid(), 'hse.manage')) THEN
          RAISE EXCEPTION 'Report d''échéance réservé au responsable HSE';
        END IF;
        INSERT INTO public.hse_history (tenant_id, country_id, entity_type, entity_id, action, comment, details, actor_id)
        VALUES (OLD.tenant_id, OLD.country_id, 'nonconformity', OLD.id, 'due_date_change', 'Report d''échéance',
                jsonb_build_object('from', OLD.due_on, 'to', NEW.due_on), auth.uid());
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $function$;
