-- Privileged regression for site check-in (logistics_confirm_site). Everything is rolled back by the inner blocks.
DO $tests$
DECLARE adm uuid; tr uuid; cl uuid; lines jsonb; n0 int; n int; others int; st text; d record; did uuid;
BEGIN
  SELECT user_id INTO adm FROM public.platform_admins LIMIT 1;
  IF adm IS NULL THEN RAISE EXCEPTION 'No regression administrator'; END IF;
  PERFORM set_config('request.jwt.claim.sub', adm::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);

  -- 1. An open trip with a client site still to receive is confirmed without error.
  SELECT t.id, l.client_id INTO tr, cl FROM public.logistics_trips t
    JOIN public.logistics_trip_loads l ON l.trip_id = t.id AND l.destination_type = 'client'
   WHERE t.status IN ('arrived','unloading') AND public.tenant_write_allowed(t.tenant_id)
     AND NOT EXISTS (SELECT 1 FROM public.logistics_load_deliveries x JOIN public.logistics_trip_loads l2 ON l2.id = x.load_id
                      WHERE l2.trip_id = t.id AND l2.destination_type = 'client' AND l2.client_id = l.client_id)
   ORDER BY t.created_at DESC LIMIT 1;
  IF tr IS NULL THEN RAISE NOTICE 'SKIP 1: no open trip with a pending client site';
  ELSE
    BEGIN
      SELECT count(*), jsonb_agg(jsonb_build_object('load_id', l.id, 'qty_delivered', l.qty_litres)) INTO n0, lines
        FROM public.logistics_trip_loads l WHERE l.trip_id = tr AND l.destination_type = 'client' AND l.client_id = cl;
      n := public.logistics_confirm_site(tr, lines);
      IF n <> n0 THEN RAISE EXCEPTION 'Confirmed % of % compartments', n, n0; END IF;
      IF (SELECT count(*) FROM public.logistics_load_deliveries x JOIN public.logistics_trip_loads l ON l.id = x.load_id
           WHERE x.trip_id = tr AND l.client_id = cl) <> n0 THEN RAISE EXCEPTION 'Deliveries not recorded'; END IF;
      SELECT count(*) INTO others FROM public.logistics_trip_loads t WHERE t.trip_id = tr
        AND (NOT EXISTS (SELECT 1 FROM public.logistics_load_deliveries x WHERE x.load_id = t.id)
          OR (t.destination_type = 'station' AND EXISTS (SELECT 1 FROM public.logistics_discharge_reversals rv WHERE rv.load_id = t.id)
            AND NOT EXISTS (SELECT 1 FROM public.logistics_discharges dd WHERE dd.load_id = t.id)));
      SELECT status INTO st FROM public.logistics_trips WHERE id = tr;
      IF st <> (CASE WHEN others = 0 THEN 'delivered' ELSE 'unloading' END) THEN RAISE EXCEPTION 'Unexpected trip status % (% pending)', st, others; END IF;
      IF NOT EXISTS (SELECT 1 FROM public.logistics_trip_events WHERE trip_id = tr AND action = 'site_checkin') THEN RAISE EXCEPTION 'Check-in not audited'; END IF;
      RAISE EXCEPTION 'rollback' USING ERRCODE = 'Z0001';
    EXCEPTION WHEN SQLSTATE 'Z0001' THEN RAISE NOTICE 'PASS 1: client site check-in'; END;
    IF EXISTS (SELECT 1 FROM public.logistics_load_deliveries x JOIN public.logistics_trip_loads l ON l.id = x.load_id WHERE x.trip_id = tr AND l.client_id = cl) THEN RAISE EXCEPTION 'Regression changes leaked'; END IF;
  END IF;

  -- 2. A cancelled station reception keeps the trip open when a client site is received again on the same truck.
  SELECT d0.* INTO d FROM public.logistics_discharges d0 JOIN public.logistics_trips t ON t.id = d0.trip_id AND t.status = 'delivered'
   WHERE public.tenant_write_allowed(t.tenant_id)
     AND NOT EXISTS (SELECT 1 FROM public.index_entries e WHERE e.station_id = d0.station_id AND e.entry_date >= coalesce(d0.discharge_date, d0.created_at::date) AND e.status = 'valide')
     AND NOT EXISTS (SELECT 1 FROM public.perequation_entries p WHERE p.discharge_id = d0.id AND p.status <> 'pending')
     AND EXISTS (SELECT 1 FROM public.logistics_trip_loads l JOIN public.logistics_load_deliveries x ON x.load_id = l.id
        WHERE l.trip_id = t.id AND l.destination_type = 'client'
          AND NOT EXISTS (SELECT 1 FROM public.logistics_delivery_notes dn JOIN public.logistics_delivery_note_signatures s ON s.note_id = dn.id AND s.role = 'consignee' WHERE dn.trip_id = t.id AND dn.client_id = l.client_id AND dn.superseded_at IS NULL)
          AND NOT EXISTS (SELECT 1 FROM public.b2b_consumptions c JOIN public.b2b_invoice_lines il ON il.consumption_id = c.id WHERE c.delivery_id = x.id))
   ORDER BY d0.created_at DESC LIMIT 1;
  IF d.id IS NULL THEN RAISE NOTICE 'SKIP 2: no delivered mixed trip';
  ELSE
    BEGIN
      tr := d.trip_id;
      SELECT l.client_id INTO cl FROM public.logistics_trip_loads l JOIN public.logistics_load_deliveries x ON x.load_id = l.id
       WHERE l.trip_id = tr AND l.destination_type = 'client'
         AND NOT EXISTS (SELECT 1 FROM public.logistics_delivery_notes dn JOIN public.logistics_delivery_note_signatures s ON s.note_id = dn.id AND s.role = 'consignee' WHERE dn.trip_id = tr AND dn.client_id = l.client_id AND dn.superseded_at IS NULL)
         AND NOT EXISTS (SELECT 1 FROM public.b2b_consumptions c JOIN public.b2b_invoice_lines il ON il.consumption_id = c.id WHERE c.delivery_id = x.id) LIMIT 1;
      SELECT jsonb_agg(jsonb_build_object('load_id', l.id, 'qty_delivered', l.qty_litres)) INTO lines
        FROM public.logistics_trip_loads l WHERE l.trip_id = tr AND l.destination_type = 'client' AND l.client_id = cl;
      PERFORM public.logistics_discharge_reverse(d.id, 'Regression check-in with cancelled station reception');
      PERFORM public.logistics_site_delivery_reverse(tr, cl, 'Regression check-in with cancelled station reception');
      PERFORM public.logistics_confirm_site(tr, lines);
      IF (SELECT status FROM public.logistics_trips WHERE id = tr) <> 'unloading' THEN RAISE EXCEPTION 'Trip closed with a cancelled station reception pending'; END IF;
      did := public.logistics_discharge(d.load_id, d.tank_id, d.gauge_before, d.gauge_after, 'Regression re-reception', d.discharge_date);
      IF (SELECT status FROM public.logistics_trips WHERE id = tr) <> 'delivered' THEN RAISE EXCEPTION 'Trip not closed after every reception'; END IF;
      RAISE EXCEPTION 'rollback' USING ERRCODE = 'Z0001';
    EXCEPTION WHEN SQLSTATE 'Z0001' THEN RAISE NOTICE 'PASS 2: mixed trip stays open until the station reception is redone'; END;
    IF NOT EXISTS (SELECT 1 FROM public.logistics_discharges WHERE id = d.id) THEN RAISE EXCEPTION 'Regression changes leaked'; END IF;
  END IF;
END $tests$;
