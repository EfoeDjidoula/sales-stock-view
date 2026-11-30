CREATE OR REPLACE FUNCTION public.stock_movement_before()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  uid uuid := auth.uid();
  is_validator boolean := public.is_platform_admin(uid) OR public.has_permission(uid, 'stock.validate') OR EXISTS (SELECT 1 FROM public.workflow_requests w WHERE w.id::text = nullif(current_setting('lumatek.workflow_exec', true),'') AND w.status = 'approved' AND w.executed_at IS NULL);
  via_index boolean := current_setting('lumatek.index_validate', true) = 'on';
  gauge_checked boolean := current_setting('lumatek.discharge_gauge', true) = 'on';
  loc uuid; avail numeric; tk record; entry_id uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Le registre des mouvements de stock est immuable'; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status <> 'pending' OR NEW.status NOT IN ('validated','rejected') THEN RAISE EXCEPTION 'Le registre des mouvements de stock est immuable'; END IF;
    IF NOT is_validator THEN RAISE EXCEPTION 'Validation réservée aux utilisateurs autorisés (stock.validate)'; END IF;
    IF (to_jsonb(NEW) - ARRAY['status','validated_by','validated_at','validation_note'])
       IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['status','validated_by','validated_at','validation_note']) THEN
      RAISE EXCEPTION 'Seul le statut de validation peut être modifié';
    END IF;
    NEW.validated_by := uid; NEW.validated_at := now();
    IF NEW.status = 'validated' AND NEW.movement_type IN ('exit','sale','transfer_out','adjustment_out') THEN
      loc := CASE WHEN NEW.location_type = 'station' THEN NEW.station_id ELSE NEW.depot_id END;
      avail := public.stock_theoretical(NEW.location_type, loc, NEW.tank_id, NEW.product_id);
      IF NEW.quantity > avail THEN RAISE EXCEPTION 'Stock insuffisant : % L disponibles', avail; END IF;
    END IF;
    RETURN NEW;
  END IF;
  SELECT NULL::uuid AS station_id, NULL::uuid AS product_id, NULL::numeric AS capacity_liters INTO tk;
  NEW.requested_by := uid;
  NEW.requested_by_name := (SELECT full_name FROM public.profiles WHERE user_id = uid);
  NEW.created_at := now();
  IF NEW.movement_type IN ('adjustment_in','adjustment_out','inventory') AND COALESCE(btrim(NEW.reason), '') = '' THEN
    RAISE EXCEPTION 'Un motif est obligatoire pour un ajustement ou un inventaire';
  END IF;
  IF NEW.movement_type = 'inventory' AND NEW.physical_level IS NULL THEN
    RAISE EXCEPTION 'Le niveau physique mesuré est obligatoire pour un inventaire';
  END IF;
  IF NEW.quantity < 0 OR (NEW.movement_type NOT IN ('inventory','initial') AND NEW.quantity = 0) THEN
    RAISE EXCEPTION 'La quantité doit être positive ; 0 L est autorisé pour un stock initial ou un inventaire';
  END IF;
  IF NEW.movement_date > now() THEN RAISE EXCEPTION 'La date du mouvement ne peut pas être dans le futur'; END IF;
  IF NEW.tank_id IS NOT NULL THEN
    SELECT station_id, product_id, capacity_liters INTO tk FROM public.tanks WHERE id = NEW.tank_id;
    IF NEW.location_type <> 'station' OR tk.station_id IS DISTINCT FROM NEW.station_id THEN
      RAISE EXCEPTION 'La cuve n''appartient pas à cette station';
    END IF;
    IF tk.product_id IS NOT NULL AND tk.product_id <> NEW.product_id THEN
      RAISE EXCEPTION 'Le produit ne correspond pas au produit de la cuve';
    END IF;
  END IF;
  IF via_index AND NEW.tank_id IS NOT NULL AND NEW.movement_type IN ('sale','inventory') AND NEW.reference LIKE 'IDX-%' THEN
    SELECT e.id INTO entry_id FROM public.index_entries e
    JOIN public.index_tank_readings r ON r.entry_id = e.id
    WHERE r.tank_id = NEW.tank_id
      AND 'IDX-' || to_char(e.entry_date, 'YYYYMMDD') || '-' || left(e.id::text, 8) = NEW.reference
    LIMIT 1;
    IF entry_id IS NOT NULL THEN PERFORM public.initialize_tank_opening(entry_id, NEW.tank_id); END IF;
  END IF;
  loc := CASE WHEN NEW.location_type = 'station' THEN NEW.station_id ELSE NEW.depot_id END;
  avail := CASE WHEN via_index
    THEN public.stock_balance_internal(NEW.location_type, loc, NEW.tank_id, NEW.product_id)
    ELSE public.stock_theoretical(NEW.location_type, loc, NEW.tank_id, NEW.product_id) END;
  IF NEW.movement_type = 'inventory' THEN NEW.theoretical_at_count := avail; NEW.quantity := 0; END IF;
  IF NEW.movement_type IN ('adjustment_in','adjustment_out','inventory') THEN
    NEW.status := CASE WHEN is_validator THEN 'validated' ELSE 'pending' END;
  ELSIF NEW.movement_type = 'initial' THEN
    IF EXISTS (SELECT 1 FROM public.stock_movements WHERE movement_type = 'initial' AND status <> 'rejected'
               AND product_id = NEW.product_id AND tank_id IS NOT DISTINCT FROM NEW.tank_id
               AND station_id IS NOT DISTINCT FROM NEW.station_id AND depot_id IS NOT DISTINCT FROM NEW.depot_id) THEN
      RAISE EXCEPTION 'Un stock initial existe déjà : utilisez un ajustement';
    END IF;
    NEW.status := CASE WHEN is_validator OR via_index THEN 'validated' ELSE 'pending' END;
  ELSE
    NEW.status := 'validated';
  END IF;
  IF NEW.status = 'validated' THEN
    NEW.validated_by := uid; NEW.validated_at := now();
    IF NEW.movement_type IN ('exit','sale','transfer_out','adjustment_out') AND NEW.quantity > avail THEN
      RAISE EXCEPTION 'Stock insuffisant : % L disponibles', avail;
    END IF;
    IF NEW.movement_type = 'initial' AND tk.capacity_liters IS NOT NULL AND NEW.quantity > tk.capacity_liters THEN
      RAISE EXCEPTION 'Capacité de la cuve dépassée (% L)', tk.capacity_liters;
    ELSIF NEW.movement_type IN ('entry','transfer_in','adjustment_in') AND tk.capacity_liters IS NOT NULL
       AND NOT (gauge_checked AND NEW.movement_type = 'entry')
       AND avail + NEW.quantity > tk.capacity_liters THEN
      RAISE EXCEPTION 'Capacité de la cuve dépassée (% L)', tk.capacity_liters;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.logistics_discharge(_load uuid, _tank uuid, _before numeric, _after numeric, _note text DEFAULT NULL::text, _date date DEFAULT NULL::date)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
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
  SELECT count(*) INTO pending FROM logistics_trip_loads x WHERE x.trip_id=t.id AND NOT EXISTS (SELECT 1 FROM logistics_load_deliveries y WHERE y.load_id=x.id);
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