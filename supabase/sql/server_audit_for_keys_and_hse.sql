-- Server routines must record their audit trail with audit_business_event: log_audit_event only accepts the five
-- actions a browser may report (login, logout, country_switch, export, view_sensitive) and raised "Action non autorisée"
-- for anything else, which aborted API key management and the HSE workflow at their audit step.

CREATE OR REPLACE FUNCTION public.api_key_create(_tenant uuid, _name text, _integration text, _scopes text[], _countries uuid[], _rate integer, _expires timestamp with time zone, _rotated_from uuid DEFAULT NULL::uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
DECLARE raw text; pre text; nid uuid; bad uuid;
  allowed text[] := ARRAY['stations:read','products:read','stocks:read','sales:read','orders:read','deliveries:read','fuelcards:read','b2b:read','reports:read'];
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'Accès refusé'; END IF;
  IF coalesce(trim(_name),'') = '' THEN RAISE EXCEPTION 'Nom requis'; END IF;
  IF _scopes IS NULL OR cardinality(_scopes) = 0 OR NOT (_scopes <@ allowed) THEN RAISE EXCEPTION 'Scopes invalides'; END IF;
  IF _countries IS NULL OR cardinality(_countries) = 0 THEN RAISE EXCEPTION 'Au moins un pays requis'; END IF;
  SELECT c INTO bad FROM unnest(_countries) c WHERE NOT EXISTS (SELECT 1 FROM tenant_countries tc WHERE tc.tenant_id=_tenant AND tc.country_id=c AND tc.is_active) LIMIT 1;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'Pays non actif pour ce client'; END IF;
  raw := 'lmtk_live_' || encode(gen_random_bytes(24), 'hex');
  pre := left(raw, 18);
  INSERT INTO api_keys(tenant_id,name,integration,prefix,key_hash,scopes,allowed_countries,rate_limit_per_minute,expires_at,rotated_from,created_by)
  VALUES (_tenant, trim(_name), nullif(trim(_integration),''), pre, encode(digest(raw,'sha256'),'hex'), _scopes, _countries, coalesce(_rate,60), _expires, _rotated_from, auth.uid())
  RETURNING id INTO nid;
  PERFORM public.audit_business_event('api_key.create','api_hub','api_key',nid::text,NULL,jsonb_build_object('tenant',_tenant,'scopes',_scopes,'prefix',pre),NULL);
  RETURN jsonb_build_object('id',nid,'key',raw,'prefix',pre);
END $function$;

CREATE OR REPLACE FUNCTION public.api_key_revoke(_id uuid, _reason text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'Accès refusé'; END IF;
  IF coalesce(trim(_reason),'') = '' THEN RAISE EXCEPTION 'Motif requis'; END IF;
  UPDATE api_keys SET status='revoked', revoked_at=now(), revoked_by=auth.uid(), revoke_reason=_reason WHERE id=_id AND status='active';
  IF NOT FOUND THEN RAISE EXCEPTION 'Clé introuvable ou déjà révoquée'; END IF;
  PERFORM public.audit_business_event('api_key.revoke','api_hub','api_key',_id::text,NULL,jsonb_build_object('reason',_reason),NULL);
END $function$;

-- Rotation: the replaced key is revoked at once (no overlap window).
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
  PERFORM public.audit_business_event('api_key.rotate','api_hub','api_key',_id::text,NULL,jsonb_build_object('new_key',res->>'id'),NULL);
  RETURN res;
END $function$;

CREATE OR REPLACE FUNCTION public.hse_action(_entity text, _id uuid, _action text, _comment text DEFAULT NULL::text, _data jsonb DEFAULT '{}'::jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE i hse_inspections; n hse_nonconformities; s numeric; newst text; uid uuid := auth.uid();
BEGIN PERFORM public.rbac_require_permission(CASE WHEN _entity='inspection' THEN 'hse_inspections.' ELSE 'hse_nonconformities.' END || _action);
  IF NOT public.can_write_module(uid, 'stations') THEN RAISE EXCEPTION 'Droit insuffisant'; END IF;
  PERFORM set_config('hse.rpc', '1', true);
  IF _entity = 'inspection' THEN
    SELECT * INTO i FROM hse_inspections WHERE id = _id FOR UPDATE;
    IF i.id IS NULL OR NOT public.can_access_tenant_country(uid, i.tenant_id, i.country_id) THEN RAISE EXCEPTION 'Inspection introuvable'; END IF;
    IF NOT public.tenant_write_allowed(i.tenant_id) THEN RAISE EXCEPTION 'Licence en lecture seule'; END IF;
    IF _action = 'submit' AND i.status IN ('draft','rejected') THEN
      IF EXISTS (SELECT 1 FROM hse_checklist_items ci WHERE ci.checklist_id = i.checklist_id AND ci.is_active
                 AND NOT EXISTS (SELECT 1 FROM hse_inspection_answers a WHERE a.inspection_id = i.id AND a.item_id = ci.id)) THEN
        RAISE EXCEPTION 'Tous les points de contrôle doivent être renseignés';
      END IF;
      SELECT round(100 * coalesce(sum(ci.weight) FILTER (WHERE a.result = 'ok'), 0) / nullif(sum(ci.weight) FILTER (WHERE a.result <> 'na'), 0), 1)
        INTO s FROM hse_inspection_answers a JOIN hse_checklist_items ci ON ci.id = a.item_id WHERE a.inspection_id = i.id;
      IF s IS NULL THEN RAISE EXCEPTION 'Aucun point de contrôle applicable : score impossible'; END IF;
      UPDATE hse_inspections SET status = 'submitted', score = s, submitted_by = uid, submitted_at = now() WHERE id = i.id;
      newst := 'submitted';
    ELSIF _action = 'validate' AND i.status = 'submitted' THEN
      UPDATE hse_inspections SET status = 'validated', validated_by = uid, validated_at = now() WHERE id = i.id;
      INSERT INTO hse_nonconformities (tenant_id, country_id, station_id, inspection_id, item_id, title, description, severity, due_on, created_by)
      SELECT i.tenant_id, i.country_id, i.station_id, i.id, ci.id, ci.label, a.comment,
             CASE WHEN ci.is_critical THEN 'critical' ELSE 'major' END,
             i.inspected_on + CASE WHEN ci.is_critical THEN 7 ELSE 30 END, uid
      FROM hse_inspection_answers a JOIN hse_checklist_items ci ON ci.id = a.item_id
      WHERE a.inspection_id = i.id AND a.result = 'nok';
      newst := 'validated';
    ELSIF _action = 'reject' AND i.status = 'submitted' THEN
      IF coalesce(trim(_comment), '') = '' THEN RAISE EXCEPTION 'Motif de rejet obligatoire'; END IF;
      UPDATE hse_inspections SET status = 'draft', score = NULL WHERE id = i.id;
      newst := 'draft';
    ELSE RAISE EXCEPTION 'Action % impossible au statut %', _action, i.status; END IF;
    INSERT INTO hse_history (tenant_id, country_id, entity_type, entity_id, action, comment, details)
      VALUES (i.tenant_id, i.country_id, 'inspection', i.id, _action, _comment, jsonb_build_object('from', i.status, 'to', newst, 'score', s));
    PERFORM public.audit_business_event('hse_inspection_' || _action, 'hse', 'hse_inspection', i.id::text, i.country_id, jsonb_build_object('to', newst, 'comment', _comment), NULL);
  ELSIF _entity = 'nonconformity' THEN
    SELECT * INTO n FROM hse_nonconformities WHERE id = _id FOR UPDATE;
    IF n.id IS NULL OR NOT public.can_access_tenant_country(uid, n.tenant_id, n.country_id) THEN RAISE EXCEPTION 'Non-conformité introuvable'; END IF;
    IF NOT public.tenant_write_allowed(n.tenant_id) THEN RAISE EXCEPTION 'Licence en lecture seule'; END IF;
    IF _action = 'start' AND n.status = 'open' THEN newst := 'in_progress';
      UPDATE hse_nonconformities SET status = newst WHERE id = n.id;
    ELSIF _action = 'submit_closure' AND n.status IN ('open','in_progress') THEN
      IF coalesce(trim(_data->>'proof'), '') = '' THEN RAISE EXCEPTION 'Preuve de clôture obligatoire'; END IF;
      newst := 'pending_validation';
      UPDATE hse_nonconformities SET status = newst, closure_proof = _data->>'proof', closure_attachment = nullif(_data->>'attachment', ''),
        closure_submitted_by = uid, closure_submitted_at = now() WHERE id = n.id;
    ELSIF _action = 'validate_closure' AND n.status = 'pending_validation' THEN
      IF n.closure_submitted_by = uid THEN RAISE EXCEPTION 'La clôture doit être validée par une autre personne'; END IF;
      newst := 'closed';
      UPDATE hse_nonconformities SET status = newst, closed_by = uid, closed_at = now() WHERE id = n.id;
    ELSIF _action = 'reject_closure' AND n.status = 'pending_validation' THEN
      IF coalesce(trim(_comment), '') = '' THEN RAISE EXCEPTION 'Motif obligatoire'; END IF;
      newst := 'in_progress';
      UPDATE hse_nonconformities SET status = newst WHERE id = n.id;
    ELSIF _action = 'reopen' AND n.status = 'closed' THEN
      IF coalesce(trim(_comment), '') = '' THEN RAISE EXCEPTION 'Motif de réouverture obligatoire'; END IF;
      newst := 'in_progress';
      UPDATE hse_nonconformities SET status = newst, closed_by = NULL, closed_at = NULL WHERE id = n.id;
    ELSE RAISE EXCEPTION 'Action % impossible au statut %', _action, n.status; END IF;
    INSERT INTO hse_history (tenant_id, country_id, entity_type, entity_id, action, comment, details)
      VALUES (n.tenant_id, n.country_id, 'nonconformity', n.id, _action, _comment, jsonb_build_object('from', n.status, 'to', newst, 'proof', _data->>'proof'));
    PERFORM public.audit_business_event('hse_nc_' || _action, 'hse', 'hse_nonconformity', n.id::text, n.country_id, jsonb_build_object('to', newst, 'comment', _comment), NULL);
  ELSE RAISE EXCEPTION 'Entité inconnue'; END IF;
  RETURN newst;
END $function$;
