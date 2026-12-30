-- Reopen station reception after reversal, retaining immutable delivery proof.
CREATE OR REPLACE FUNCTION public.logistics_discharge_reverse(_id uuid, _reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); d record; t record; mv uuid; rid uuid; dd date; tz text; new_status text;
BEGIN
  SELECT * INTO d FROM logistics_discharges WHERE id = _id FOR UPDATE;
  IF NOT FOUND OR NOT can_access_tenant_country(uid, d.tenant_id, d.country_id) THEN RAISE EXCEPTION 'Dépotage introuvable'; END IF;
  IF NOT tenant_write_allowed(d.tenant_id) THEN RAISE EXCEPTION 'Licence en lecture seule'; END IF;
  IF NOT (is_platform_admin(uid) OR has_permission(uid, 'supplies.validate')) THEN RAISE EXCEPTION 'Droit supplies.validate requis'; END IF;
  IF NOT station_in_my_scope(d.station_id) THEN RAISE EXCEPTION 'Station hors de votre périmètre'; END IF;
  IF COALESCE(btrim(_reason), '') = '' THEN RAISE EXCEPTION 'Un motif est obligatoire'; END IF;
  SELECT COALESCE(c.timezone, 'Africa/Porto-Novo') INTO tz FROM countries c WHERE c.id = d.country_id;
  dd := COALESCE(d.discharge_date, (d.created_at AT TIME ZONE COALESCE(tz, 'Africa/Porto-Novo'))::date);
  IF EXISTS (SELECT 1 FROM index_entries e WHERE e.station_id = d.station_id AND e.entry_date >= dd AND e.status = 'valide') THEN
    RAISE EXCEPTION 'Annulation impossible : une saisie d''index validée existe à partir du %', to_char(dd, 'DD/MM/YYYY');
  END IF;
  IF EXISTS (SELECT 1 FROM perequation_entries p WHERE p.discharge_id = _id AND p.status <> 'pending') THEN
    RAISE EXCEPTION 'Annulation impossible : la péréquation de ce dépotage est déjà réclamée';
  END IF;
  SELECT * INTO t FROM logistics_trips WHERE id = d.trip_id FOR UPDATE;
  IF d.stock_booked THEN
    INSERT INTO stock_movements(tenant_id,country_id,location_type,station_id,tank_id,product_id,movement_type,quantity,reason,reference,movement_date)
    VALUES (d.tenant_id,d.country_id,'station',d.station_id,d.tank_id,d.product_id,'adjustment_out',d.qty_bl,
      'Annulation dépotage compartiment ' || COALESCE(t.reference,'') || ' : ' || btrim(_reason), t.reference,
      CASE WHEN dd = current_date THEN now() ELSE (dd::timestamp + time '12:00') END)
    RETURNING id INTO mv;
  END IF;
  INSERT INTO logistics_discharge_reversals(discharge_id,tenant_id,country_id,trip_id,load_id,station_id,tank_id,product_id,qty_bl,gauge_before,gauge_after,discharge_date,stock_movement_id,reversal_movement_id,snapshot,reason,author_id,author_name)
  VALUES (d.id,d.tenant_id,d.country_id,d.trip_id,d.load_id,d.station_id,d.tank_id,d.product_id,d.qty_bl,d.gauge_before,d.gauge_after,dd,d.stock_movement_id,mv,to_jsonb(d),btrim(_reason),uid,(SELECT full_name FROM profiles WHERE user_id = uid))
  RETURNING id INTO rid;
  DELETE FROM perequation_entries WHERE discharge_id = _id AND status = 'pending';
  PERFORM set_config('lumatek.discharge_reverse', _id::text, true);
  DELETE FROM logistics_discharges WHERE id = _id;
  PERFORM set_config('lumatek.discharge_reverse', '', true);
  new_status := t.status;
  IF t.status = 'delivered' THEN
    UPDATE logistics_trips SET status = 'unloading', delivered_at = NULL, qty_delivered = NULL, updated_at = now() WHERE id = d.trip_id;
    new_status := 'unloading';
  END IF;
  INSERT INTO logistics_trip_events(tenant_id,country_id,trip_id,action,from_status,to_status,reason,data,author_id)
  VALUES (d.tenant_id,d.country_id,d.trip_id,'discharge_reverse',t.status,new_status,
    format('Dépotage annulé (BL %s L, jaugé %s L, date %s) : %s', d.qty_bl, d.gauge_after - d.gauge_before, to_char(dd,'DD/MM/YYYY'), btrim(_reason)),
    jsonb_build_object('reversal_id', rid, 'load_id', d.load_id, 'movement_id', mv), uid);
  UPDATE index_tank_readings r SET updated_at = now()
   WHERE r.tank_id = d.tank_id AND r.entry_date = dd
     AND EXISTS (SELECT 1 FROM index_entries e WHERE e.id = r.entry_id AND e.status <> 'valide');
  RETURN rid;
END $function$;

CREATE OR REPLACE FUNCTION public.logistics_discharge(_load uuid, _tank uuid, _before numeric, _after numeric, _note text DEFAULT NULL::text, _date date DEFAULT NULL::date)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE l record; t record; tk record; uid uuid := auth.uid(); mv uuid; did uuid; book boolean; pending int; d date := coalesce(_date, current_date);
BEGIN
  IF d > current_date THEN RAISE EXCEPTION 'Date de dépotage future interdite'; END IF;
  SELECT * INTO l FROM logistics_trip_loads WHERE id = _load;
  IF NOT FOUND THEN RAISE EXCEPTION 'Compartiment introuvable'; END IF;
  SELECT * INTO t FROM logistics_trips WHERE id = l.trip_id FOR UPDATE;
  IF NOT can_access_tenant_country(uid, t.tenant_id, t.country_id) THEN RAISE EXCEPTION 'Accès refusé'; END IF;
  IF NOT (is_platform_admin(uid) OR has_permission(uid, 'supplies.validate') OR has_permission(uid, 'depotages.create')) THEN RAISE EXCEPTION 'Droit dépotage requis'; END IF;
  IF NOT (is_module_enabled(t.tenant_id,t.country_id,'logistique') OR is_module_enabled(t.tenant_id,t.country_id,'logistique_avancee')) THEN RAISE EXCEPTION 'Licence ou module indisponible'; END IF;
  IF l.destination_type <> 'station' OR l.station_id IS NULL THEN RAISE EXCEPTION 'Dépotage réservé aux compartiments livrés à une station'; END IF;
  IF NOT station_in_my_scope(l.station_id) THEN RAISE EXCEPTION 'Station hors de votre périmètre'; END IF;
  IF EXISTS (SELECT 1 FROM logistics_discharges WHERE load_id = _load) THEN RAISE EXCEPTION 'Compartiment déjà dépoté'; END IF;
  SELECT * INTO tk FROM tanks WHERE id = _tank;
  IF NOT FOUND OR tk.station_id <> l.station_id THEN RAISE EXCEPTION 'La cuve n''appartient pas à la station livrée'; END IF;
  IF tk.product_id IS NOT NULL AND tk.product_id <> l.product_id THEN RAISE EXCEPTION 'Produit du compartiment différent du produit de la cuve'; END IF;
  IF _before IS NULL OR _after IS NULL OR _before < 0 OR _after < _before THEN RAISE EXCEPTION 'Jauges invalides (après ≥ avant ≥ 0)'; END IF;
  IF tk.capacity_liters IS NOT NULL AND _after > tk.capacity_liters THEN RAISE EXCEPTION 'Jauge après supérieure à la capacité de la cuve'; END IF;
  IF NOT EXISTS (SELECT 1 FROM logistics_load_deliveries WHERE load_id = _load) THEN
    IF t.status NOT IN ('arrived','unloading') THEN RAISE EXCEPTION 'Le camion doit être arrivé à la station'; END IF;
    INSERT INTO logistics_load_deliveries(tenant_id,country_id,trip_id,load_id,qty_delivered,note,author_id)
    VALUES (t.tenant_id,t.country_id,t.id,_load,l.qty_litres,'Livraison confirmée par le dépotage',uid);
    IF t.status = 'arrived' THEN UPDATE logistics_trips SET status='unloading', unloading_started_at=now() WHERE id=t.id; END IF;
  END IF;
  book := t.supply_request_id IS NULL;
  IF book THEN
    -- La capacité a été contrôlée sur la jauge physique après dépotage ci-dessus.
    PERFORM set_config('lumatek.discharge_gauge', 'on', true);
    INSERT INTO stock_movements(tenant_id,country_id,location_type,station_id,tank_id,product_id,movement_type,quantity,reason,reference,movement_date)
    VALUES (t.tenant_id,t.country_id,'station',l.station_id,_tank,l.product_id,'entry',l.qty_litres,'Dépotage compartiment (volume BL)',t.reference,
      CASE WHEN d = current_date THEN now() ELSE (d::timestamp + time '12:00') END)
    RETURNING id INTO mv;
    PERFORM set_config('lumatek.discharge_gauge', 'off', true);
  END IF;
  INSERT INTO logistics_discharges(tenant_id,country_id,trip_id,load_id,station_id,tank_id,product_id,qty_bl,gauge_before,gauge_after,stock_booked,stock_movement_id,note,author_id,discharge_date)
  VALUES (t.tenant_id,t.country_id,t.id,_load,l.station_id,_tank,l.product_id,l.qty_litres,_before,_after,book,mv,nullif(btrim(_note),''),uid,d)
  RETURNING id INTO did;
  INSERT INTO logistics_trip_events(tenant_id,country_id,trip_id,action,from_status,to_status,reason,author_id)
  VALUES (t.tenant_id,t.country_id,t.id,'discharge',t.status,t.status,format('Cuve %s : BL %s L, jaugé %s L, date %s', tk.name, l.qty_litres, _after-_before, to_char(d,'DD/MM/YYYY')),uid);
  SELECT count(*) INTO pending FROM logistics_trip_loads x WHERE x.trip_id=t.id AND (
    NOT EXISTS (SELECT 1 FROM logistics_load_deliveries y WHERE y.load_id=x.id)
    OR (x.destination_type = 'station' AND EXISTS (SELECT 1 FROM logistics_discharge_reversals r WHERE r.load_id=x.id)
      AND NOT EXISTS (SELECT 1 FROM logistics_discharges y WHERE y.load_id=x.id))
  );
  IF pending = 0 AND t.status IN ('arrived','unloading') THEN
    BEGIN
      UPDATE logistics_trips SET status='delivered', delivered_at=now() WHERE id=t.id;
      INSERT INTO logistics_trip_events(trip_id,tenant_id,country_id,action,from_status,to_status,reason,data,author_id)
      VALUES (t.id,t.tenant_id,t.country_id,'deliver_auto','unloading','delivered','Clôture automatique : tous les compartiments dépotés','{}'::jsonb,uid);
    EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Clôture automatique impossible: %', SQLERRM;
    END;
  END IF;
  RETURN did;
END $function$;

REVOKE EXECUTE ON FUNCTION public.logistics_discharge_reverse(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.logistics_discharge_reverse(uuid,text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.logistics_discharge(uuid,uuid,numeric,numeric,text,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.logistics_discharge(uuid,uuid,numeric,numeric,text,date) TO authenticated;

-- Site check-in must also retain cancelled station receptions in the open trip.
CREATE OR REPLACE FUNCTION public.logistics_confirm_site(_trip uuid, _lines jsonb, _note text DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); r record; l jsonb; ld record; dest uuid; dtype text; n int := 0; q numeric; missing int; pending int; new_status text;
BEGIN PERFORM public.rbac_require_permission('transport.confirm_site');
  SELECT * INTO r FROM public.logistics_trips WHERE id = _trip FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transport introuvable'; END IF;
  IF NOT public.can_access_tenant_country(uid, r.tenant_id, r.country_id) THEN RAISE EXCEPTION 'Périmètre non autorisé'; END IF;
  IF NOT public.tenant_write_allowed(r.tenant_id) THEN RAISE EXCEPTION 'Licence en lecture seule'; END IF;
  IF NOT public.can_write_module(uid, 'supplies') THEN RAISE EXCEPTION 'Droit supplies requis'; END IF;
  IF r.status NOT IN ('arrived','unloading') THEN RAISE EXCEPTION 'Check-in possible uniquement à l''arrivée / au déchargement'; END IF;
  IF jsonb_typeof(_lines) <> 'array' OR jsonb_array_length(_lines) = 0 THEN RAISE EXCEPTION 'Aucune ligne à valider'; END IF;
  FOR l IN SELECT * FROM jsonb_array_elements(_lines) LOOP
    SELECT * INTO ld FROM public.logistics_trip_loads WHERE id = (l->>'load_id')::uuid AND trip_id = _trip;
    IF NOT FOUND THEN RAISE EXCEPTION 'Ligne de chargement étrangère au transport'; END IF;
    IF dtype IS NULL THEN dtype := ld.destination_type; dest := COALESCE(ld.station_id, ld.client_id);
    ELSIF dtype <> ld.destination_type OR dest <> COALESCE(ld.station_id, ld.client_id) THEN RAISE EXCEPTION 'Un check-in porte sur un seul site'; END IF;
    q := NULLIF(l->>'qty_delivered','')::numeric;
    IF q IS NULL OR q < 0 THEN RAISE EXCEPTION 'Quantité livrée invalide'; END IF;
    IF q > ld.qty_litres THEN RAISE EXCEPTION 'Quantité livrée (% L) supérieure à la capacité chargée du compartiment (% L)', q, ld.qty_litres; END IF;
    IF EXISTS (SELECT 1 FROM public.logistics_load_deliveries WHERE load_id = ld.id) THEN RAISE EXCEPTION 'Compartiment déjà livré'; END IF;
    INSERT INTO public.logistics_load_deliveries (tenant_id, country_id, trip_id, load_id, qty_delivered, note, author_id)
    VALUES (r.tenant_id, r.country_id, _trip, ld.id, q, _note, uid);
    n := n + 1;
  END LOOP;
  SELECT count(*) INTO missing FROM public.logistics_trip_loads t
   WHERE t.trip_id = _trip AND t.destination_type = dtype AND COALESCE(t.station_id, t.client_id) = dest
     AND NOT EXISTS (SELECT 1 FROM public.logistics_load_deliveries x WHERE x.load_id = t.id);
  IF missing > 0 THEN RAISE EXCEPTION 'Tous les compartiments du site doivent être validés ensemble (% manquant(s))', missing; END IF;
  new_status := r.status;
  IF r.status = 'arrived' THEN UPDATE public.logistics_trips SET status = 'unloading', unloading_started_at = now() WHERE id = _trip; new_status := 'unloading'; END IF;
  INSERT INTO public.logistics_trip_events (trip_id, tenant_id, country_id, action, from_status, to_status, data, author_id)
  VALUES (_trip, r.tenant_id, r.country_id, 'site_checkin', r.status, new_status,
    jsonb_build_object('destination_type', dtype, 'destination_id', dest, 'lines', _lines, 'note', _note), uid);
  -- Automatic closure once every site is checked in; manual "deliver" stays available as fallback.
  SELECT count(*) INTO pending FROM public.logistics_trip_loads t WHERE t.trip_id = _trip
    AND (NOT EXISTS (SELECT 1 FROM public.logistics_load_deliveries x WHERE x.load_id = t.id)
      OR (t.destination_type = 'station' AND EXISTS (SELECT 1 FROM public.logistics_discharge_reversals rv WHERE rv.load_id=t.id)
        AND NOT EXISTS (SELECT 1 FROM public.logistics_discharges d WHERE d.load_id=t.id)));
  IF pending = 0 THEN
    BEGIN
      UPDATE public.logistics_trips SET status = 'delivered', delivered_at = now() WHERE id = _trip;
      INSERT INTO public.logistics_trip_events (trip_id, tenant_id, country_id, action, from_status, to_status, reason, data, author_id)
      VALUES (_trip, r.tenant_id, r.country_id, 'deliver_auto', new_status, 'delivered', 'Clôture automatique : tous les sites livrés', '{}'::jsonb, uid);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Clôture automatique impossible: %', SQLERRM;
    END;
  END IF;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.logistics_confirm_site(uuid, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.logistics_confirm_site(uuid, jsonb, text) TO authenticated;