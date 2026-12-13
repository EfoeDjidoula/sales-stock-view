CREATE OR REPLACE FUNCTION public.account_closing_compute(_station uuid, _from date, _to date, _pending boolean, _ps numeric, _pg numeric)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE tz text; sales jsonb; tanks jsonb; st record; vte numeric; appro numeric; ctrl numeric; ecv numeric;
BEGIN
  SELECT s.id, s.country_id INTO st FROM stations s WHERE s.id = _station;
  SELECT COALESCE(NULLIF(c.timezone,''), 'Africa/Porto-Novo') INTO tz FROM countries c WHERE c.id = st.country_id;
  tz := COALESCE(tz, 'Africa/Porto-Novo');
  WITH e AS (SELECT * FROM index_entries WHERE station_id = _station AND entry_date BETWEEN _from AND _to
             AND status = ANY (CASE WHEN _pending THEN ARRAY['valide','pre_enregistre'] ELSE ARRAY['valide'] END))
  SELECT jsonb_build_object(
    'montant', round(COALESCE(sum(vente_globale),0)),
    'versementBanque', round(COALESCE(sum(versement_banque),0)),
    'ecart', round(COALESCE(sum(versement_banque),0) - (COALESCE(sum(vente_globale),0) - COALESCE(sum(autoconso_montant),0) - COALESCE(sum(bons_clients_montant),0)
       - COALESCE(sum(tickets_valeur_montant),0) - COALESCE(sum(cartes_montant),0) - COALESCE(sum(versement_momo),0))))
  INTO sales FROM e;

  WITH e AS (SELECT id FROM index_entries WHERE station_id = _station AND entry_date BETWEEN _from AND _to
             AND status = ANY (CASE WHEN _pending THEN ARRAY['valide','pre_enregistre'] ELSE ARRAY['valide'] END)),
  r AS (SELECT r.* FROM index_tank_readings r JOIN e ON e.id = r.entry_id WHERE r.station_id = _station),
  dis AS (SELECT d.tank_id, d.qty_bl, d.qty_measured, t.supply_request_id FROM logistics_discharges d
          LEFT JOIN logistics_trips t ON t.id = d.trip_id
          WHERE d.station_id = _station AND d.discharge_date BETWEEN _from AND _to),
  rec AS (
    SELECT tank_id, CASE WHEN COALESCE(qty_bl,0) > 0 THEN qty_bl ELSE COALESCE(qty_measured, qty_bl, 0) END q FROM dis
    UNION ALL
    SELECT s.tank_id, CASE WHEN COALESCE(s.qty_loaded,0) > 0 THEN s.qty_loaded ELSE COALESCE(s.qty_received,0) END
    FROM supply_requests s WHERE s.station_id = _station AND s.status = 'received'
      AND (s.received_at AT TIME ZONE tz)::date BETWEEN _from AND _to
      AND NOT EXISTS (SELECT 1 FROM dis WHERE dis.supply_request_id = s.id)),
  tk AS (SELECT t.id, t.product_type FROM tanks t WHERE t.station_id = _station
         AND (EXISTS (SELECT 1 FROM r WHERE r.tank_id = t.id) OR EXISTS (SELECT 1 FROM rec WHERE rec.tank_id = t.id))),
  lines AS (
    SELECT tk.id,
      CASE WHEN lower(tk.product_type) LIKE '%super%' OR lower(tk.product_type) LIKE '%essence%' THEN _ps
           WHEN lower(tk.product_type) LIKE '%gasoil%' OR lower(tk.product_type) LIKE '%diesel%' THEN _pg ELSE 0 END pu,
      COALESCE((SELECT stock_ouverture FROM r WHERE r.tank_id = tk.id ORDER BY entry_date ASC LIMIT 1),0) si,
      COALESCE((SELECT jauge FROM r WHERE r.tank_id = tk.id ORDER BY entry_date DESC LIMIT 1),0) jg,
      COALESCE((SELECT sum(sortie) FROM r WHERE r.tank_id = tk.id),0) so,
      COALESCE((SELECT sum(q) FROM rec WHERE rec.tank_id = tk.id),0) ap,
      EXISTS (SELECT 1 FROM r WHERE r.tank_id = tk.id) has
    FROM tk)
  SELECT COALESCE(jsonb_agg(jsonb_build_object('tankId', id, 'pu', pu, 'stockInitial', round(si,2), 'approv', round(ap,2),
           'sortie', round(so,2), 'jauge', round(jg,2), 'ecartValorise', CASE WHEN has THEN round((jg - (si + ap - so)) * pu, 2) ELSE 0 END)), '[]'::jsonb)
  INTO tanks FROM lines;

  vte := (sales->>'montant')::numeric;
  SELECT round(COALESCE(sum(round((x->>'stockInitial')::numeric * (x->>'pu')::numeric, 2) + round((x->>'approv')::numeric * (x->>'pu')::numeric, 2)),0),2),
         round(COALESCE(sum((x->>'jauge')::numeric * (x->>'pu')::numeric),0),2),
         round(COALESCE(sum((x->>'ecartValorise')::numeric),0),2)
    INTO appro, ctrl, ecv FROM jsonb_array_elements(tanks) x;
  RETURN jsonb_build_object('sales', sales, 'tanks', tanks,
    'totals', jsonb_build_object('approvisionnement', appro, 'ventes', vte, 'balance', appro - vte, 'stockControle', ctrl,
       'ecart', ctrl - (appro - vte), 'sommeEcartsValorises', ecv, 'versements', (sales->>'versementBanque')::numeric,
       'ecartVersement', (sales->>'ecart')::numeric, 'server_verified', true));
END $f$;
REVOKE EXECUTE ON FUNCTION public.account_closing_compute(uuid, date, date, boolean, numeric, numeric) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.account_closing_action(_action text, _data jsonb)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  uid uuid := auth.uid(); d jsonb := COALESCE(_data, '{}'::jsonb);
  st record; c record; last_ctrl date; new_id uuid; uname text; ref text;
  _prev date; _ctrl date; _motif text; srv jsonb; x jsonb; y jsonb; k text; gauges jsonb := '{}'::jsonb; snap jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentification requise'; END IF;
  SELECT full_name INTO uname FROM public.profiles WHERE user_id = uid;

  IF _action = 'validate' THEN
    SELECT id, tenant_id, country_id, name INTO st FROM public.stations WHERE id = (d->>'station_id')::uuid;
    IF st.id IS NULL OR NOT public.can_access_tenant_country(uid, st.tenant_id, st.country_id) THEN RAISE EXCEPTION 'Station introuvable'; END IF;
    IF NOT public.tenant_write_allowed(st.tenant_id) THEN RAISE EXCEPTION 'Licence en lecture seule'; END IF;
    IF NOT (public.is_platform_admin(uid) OR public.has_permission(uid, 'synthesis.validate')) THEN
      RAISE EXCEPTION 'Droit « Archiver un arrêté des comptes » requis';
    END IF;
    _prev := (d->>'prev_control')::date; _ctrl := (d->>'control_date')::date; _motif := d->>'motif';
    IF _prev IS NULL OR _ctrl IS NULL OR _ctrl <= _prev THEN RAISE EXCEPTION 'La date du contrôle doit suivre la date du contrôle précédent'; END IF;
    IF _ctrl > (now() AT TIME ZONE 'UTC')::date THEN RAISE EXCEPTION 'La date du contrôle ne peut pas être future'; END IF;
    IF _motif NOT IN ('periodique','prix','gerance') THEN RAISE EXCEPTION 'Motif invalide'; END IF;
    IF COALESCE(btrim(d->>'gerant'), '') = '' THEN RAISE EXCEPTION 'Le nom du gérant est obligatoire'; END IF;
    IF _motif = 'gerance' AND COALESCE(btrim(d->>'gerant_entrant'), '') = '' THEN RAISE EXCEPTION 'Le nom du gérant entrant est obligatoire pour une passation'; END IF;
    IF COALESCE((d->>'price_super')::numeric, -1) < 0 OR COALESCE((d->>'price_gasoil')::numeric, -1) < 0 THEN RAISE EXCEPTION 'Prix retenus invalides'; END IF;
    SELECT max(control_date) INTO last_ctrl FROM public.account_closings WHERE station_id = st.id AND status = 'valide';
    IF last_ctrl IS NOT NULL AND _prev <> last_ctrl THEN
      RAISE EXCEPTION 'Le contrôle précédent doit être celui du dernier arrêté validé (%)', to_char(last_ctrl, 'DD/MM/YYYY');
    END IF;

    -- Recalcul serveur : l'écran ne fait que proposer, le serveur décide
    srv := public.account_closing_compute(st.id, _prev + 1, _ctrl, COALESCE((d->>'include_pending')::boolean, false),
                                          (d->>'price_super')::numeric, (d->>'price_gasoil')::numeric);
    snap := COALESCE(d->'snapshot', '{}'::jsonb);
    FOREACH k IN ARRAY ARRAY['montant','versementBanque','ecart'] LOOP
      IF abs(COALESCE((snap#>>ARRAY['sales','total',k])::numeric, 0) - (srv#>>ARRAY['sales',k])::numeric) > 1 THEN
        RAISE EXCEPTION 'Les ventes et versements affichés ne correspondent plus aux saisies enregistrées. Actualisez l''écran puis recommencez.';
      END IF;
    END LOOP;
    FOR x IN SELECT * FROM jsonb_array_elements(srv->'tanks') LOOP
      SELECT t INTO y FROM jsonb_array_elements(COALESCE(snap->'tanks','[]'::jsonb)) t WHERE t->>'tankId' = x->>'tankId';
      IF y IS NULL THEN RAISE EXCEPTION 'Une cuve manque dans l''arrêté affiché. Actualisez l''écran puis recommencez.'; END IF;
      FOREACH k IN ARRAY ARRAY['stockInitial','approv','sortie','jauge'] LOOP
        IF abs(COALESCE((y->>k)::numeric,0) - (x->>k)::numeric) > 1 THEN
          RAISE EXCEPTION 'Les stocks affichés ne correspondent plus aux données enregistrées. Actualisez l''écran puis recommencez.';
        END IF;
      END LOOP;
      gauges := gauges || jsonb_build_object(x->>'tankId', (x->>'jauge')::numeric);
    END LOOP;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(snap->'tanks','[]'::jsonb)) t
               WHERE (abs(COALESCE((t->>'stockInitial')::numeric,0)) + abs(COALESCE((t->>'approv')::numeric,0)) + abs(COALESCE((t->>'sortie')::numeric,0)) + abs(COALESCE((t->>'jauge')::numeric,0))) > 1
                 AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(srv->'tanks') s WHERE s->>'tankId' = t->>'tankId')) THEN
      RAISE EXCEPTION 'L''arrêté affiché contient une cuve sans données enregistrées. Actualisez l''écran puis recommencez.';
    END IF;
    snap := jsonb_set(snap, '{valuation}', COALESCE(snap->'valuation','{}'::jsonb) || (srv->'totals' - 'versements' - 'ecartVersement' - 'server_verified'));

    ref := 'ARR-' || to_char(_ctrl, 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    INSERT INTO public.account_closings (tenant_id, country_id, station_id, reference, motif, gerant, gerant_entrant, date_reprise,
      prev_control, control_date, include_pending, price_super, price_gasoil, tank_gauges, totals, snapshot, validated_by, validated_by_name)
    VALUES (st.tenant_id, st.country_id, st.id, ref, _motif, btrim(d->>'gerant'), NULLIF(btrim(d->>'gerant_entrant'), ''),
      NULLIF(d->>'date_reprise', '')::date, _prev, _ctrl, COALESCE((d->>'include_pending')::boolean, false),
      (d->>'price_super')::numeric, (d->>'price_gasoil')::numeric, gauges, srv->'totals', snap, uid, uname)
    RETURNING id INTO new_id;
    INSERT INTO public.account_closing_events (closing_id, tenant_id, country_id, action, author_id, author_name)
    VALUES (new_id, st.tenant_id, st.country_id, 'validate', uid, uname);
    RETURN new_id;

  ELSIF _action = 'cancel' THEN
    SELECT * INTO c FROM public.account_closings WHERE id = (d->>'id')::uuid FOR UPDATE;
    IF c.id IS NULL OR NOT public.can_access_tenant_country(uid, c.tenant_id, c.country_id) THEN RAISE EXCEPTION 'Arrêté introuvable'; END IF;
    IF NOT public.tenant_write_allowed(c.tenant_id) THEN RAISE EXCEPTION 'Licence en lecture seule'; END IF;
    IF NOT (public.is_platform_admin(uid) OR public.has_permission(uid, 'synthesis.administer')) THEN
      RAISE EXCEPTION 'Droit « Annuler un arrêté des comptes archivé » requis';
    END IF;
    IF c.status <> 'valide' THEN RAISE EXCEPTION 'Arrêté déjà annulé'; END IF;
    IF COALESCE(btrim(d->>'reason'), '') = '' THEN RAISE EXCEPTION 'Un motif d''annulation est obligatoire'; END IF;
    IF EXISTS (SELECT 1 FROM public.account_closings WHERE station_id = c.station_id AND status = 'valide' AND control_date > c.control_date) THEN
      RAISE EXCEPTION 'Seul le dernier arrêté validé de la station peut être annulé';
    END IF;
    PERFORM set_config('lumatek.closing_action', 'on', true);
    UPDATE public.account_closings SET status = 'annule', cancelled_by = uid, cancelled_by_name = uname,
      cancelled_at = now(), cancel_reason = btrim(d->>'reason') WHERE id = c.id;
    PERFORM set_config('lumatek.closing_action', 'off', true);
    INSERT INTO public.account_closing_events (closing_id, tenant_id, country_id, action, reason, author_id, author_name)
    VALUES (c.id, c.tenant_id, c.country_id, 'cancel', btrim(d->>'reason'), uid, uname);
    RETURN c.id;
  END IF;
  RAISE EXCEPTION 'Action inconnue %', _action;
END $function$;