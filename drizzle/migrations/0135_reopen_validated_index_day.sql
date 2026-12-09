ALTER TABLE public.index_entries ADD COLUMN IF NOT EXISTS reopen_count integer NOT NULL DEFAULT 0;

DO $do$
DECLARE src text;
BEGIN
  SELECT pg_get_functiondef('public.validate_index_entry(uuid,text)'::regprocedure) INTO src;
  src := replace(src, $q$ref := 'IDX-' || to_char(e.entry_date,'YYYYMMDD') || '-' || left(_id::text, 8);$q$,
    $q$ref := 'IDX-' || to_char(e.entry_date,'YYYYMMDD') || '-' || left(_id::text, 8) || CASE WHEN coalesce(e.reopen_count,0) > 0 THEN '-R' || e.reopen_count ELSE '' END;$q$);
  IF position('-R'' || e.reopen_count' in src) = 0 THEN RAISE EXCEPTION 'patch validate_index_entry failed'; END IF;
  EXECUTE src;
END $do$;

CREATE OR REPLACE FUNCTION public.reopen_index_day(_id uuid, _reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE uid uuid := auth.uid(); e record; cl record; m record; r record; uname text;
  rsn text := nullif(btrim(coalesce(_reason,'')),''); ref text; cref text; n int := 0;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentification requise'; END IF;
  SELECT * INTO e FROM index_entries WHERE id = _id FOR UPDATE;
  IF NOT FOUND OR NOT can_access_tenant_country(uid, e.tenant_id, e.country_id) THEN RAISE EXCEPTION 'Saisie introuvable'; END IF;
  IF NOT (is_platform_admin(uid) OR has_permission(uid, 'index_entries.validate')) THEN RAISE EXCEPTION 'Réouverture réservée au N+1 (index_entries.validate)'; END IF;
  IF NOT tenant_write_allowed(e.tenant_id) THEN RAISE EXCEPTION 'Licence en lecture seule'; END IF;
  IF e.status <> 'valide' THEN RAISE EXCEPTION 'Seule une saisie validée peut être rouverte'; END IF;
  IF rsn IS NULL OR length(rsn) < 10 THEN RAISE EXCEPTION 'Un motif précis est obligatoire (10 caractères minimum)'; END IF;
  IF EXISTS (SELECT 1 FROM index_entries WHERE station_id = e.station_id AND entry_date > e.entry_date AND status = 'valide') THEN
    RAISE EXCEPTION 'Rouvrez d''abord les journées suivantes déjà validées de cette station (ordre chronologique inverse)';
  END IF;
  SELECT full_name INTO uname FROM profiles WHERE user_id = uid;
  ref := 'IDX-' || to_char(e.entry_date,'YYYYMMDD') || '-' || left(_id::text, 8) || CASE WHEN coalesce(e.reopen_count,0) > 0 THEN '-R' || e.reopen_count ELSE '' END;

  -- 1. Neutraliser les ventes passées au stock par la validation index
  FOR m IN SELECT * FROM stock_movements WHERE reference = ref AND movement_type = 'sale' AND quantity > 0 LOOP
    INSERT INTO stock_movements(tenant_id,country_id,location_type,station_id,tank_id,product_id,movement_type,quantity,reason,reference,movement_date)
    VALUES (m.tenant_id,m.country_id,m.location_type,m.station_id,m.tank_id,m.product_id,'adjustment_in',m.quantity,
            'Annulation ventes (réouverture journée du ' || to_char(e.entry_date,'DD/MM/YYYY') || ') : ' || rsn, ref || '-ANN', m.movement_date);
    n := n + 1;
  END LOOP;

  -- 2. Clôture du jour remise en brouillon
  SELECT * INTO cl FROM daily_closures WHERE station_id = e.station_id AND closure_date = e.entry_date FOR UPDATE;
  IF FOUND AND cl.status IN ('validated','submitted') THEN
    IF cl.status = 'validated' AND NOT (cl.source = 'index' AND cl.index_entry_id = _id) THEN
      -- Clôture manuelle : ses ventes ont été passées par la clôture elle-même
      cref := 'CLO-' || to_char(cl.closure_date, 'YYYYMMDD') || '-' || left(cl.id::text, 6);
      FOR r IN SELECT tank_id, product_id, sum(volume) AS vol FROM closure_sales
               WHERE closure_id = cl.id AND tank_id IS NOT NULL AND product_id IS NOT NULL
               GROUP BY tank_id, product_id HAVING sum(volume) > 0 LOOP
        INSERT INTO stock_movements(tenant_id,country_id,location_type,station_id,tank_id,product_id,movement_type,quantity,reason,reference,movement_date)
        VALUES (cl.tenant_id,cl.country_id,'station',cl.station_id,r.tank_id,r.product_id,'adjustment_in',r.vol,
                'Annulation ventes (réouverture journée du ' || cl.closure_date || ') : ' || rsn, cref, cl.closure_date::timestamptz + interval '23 hours');
        n := n + 1;
      END LOOP;
    END IF;
    PERFORM set_config('app.closure_bypass','on',true);
    UPDATE daily_closures SET status = 'draft', last_reason = rsn, reopened_by = uid, reopened_at = now() WHERE id = cl.id;
    PERFORM set_config('app.closure_bypass','off',true);
    INSERT INTO closure_events(closure_id, tenant_id, country_id, action, from_status, to_status, reason, author_id, author_name)
    VALUES (cl.id, cl.tenant_id, cl.country_id, 'reopen', cl.status, 'draft', 'Réouverture journée index : ' || rsn, uid, uname);
  END IF;

  -- 3. Saisie index remise en pré-enregistré
  PERFORM set_config('lumatek.index_validate', 'on', true);
  UPDATE index_entries SET status = 'pre_enregistre', validated_by = NULL, validated_by_name = NULL, validated_at = NULL,
    validation_comment = NULL, sync_warnings = '[]'::jsonb, reopen_count = coalesce(reopen_count,0) + 1 WHERE id = _id;
  PERFORM set_config('lumatek.index_validate', 'off', true);
  INSERT INTO index_entry_events(entry_id, tenant_id, country_id, station_id, entry_date, action, reason, author_id, author_name)
  VALUES (_id, e.tenant_id, e.country_id, e.station_id, e.entry_date, 'reopen', rsn, uid, uname);
  PERFORM audit_business_event('index_reopen','index_entries','index_entry',_id::text,e.country_id,
    jsonb_build_object('date',e.entry_date,'reason',rsn,'compensations',n,'closure_id',cl.id),NULL);
  RETURN jsonb_build_object('id',_id,'compensations',n);
END $function$;

REVOKE EXECUTE ON FUNCTION public.reopen_index_day(uuid,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.reopen_index_day(uuid,text) TO authenticated, service_role;