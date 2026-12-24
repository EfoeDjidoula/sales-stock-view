-- Privileged regression checks for B2B site delivery reversal (run as a verification migration). Everything is rolled back by the inner block.
DO $tests$
DECLARE adm uuid; plain uuid; tr uuid; cl uuid; te uuid; did uuid; n0 int; n int; lines jsonb;
BEGIN
 BEGIN
  IF has_function_privilege('anon', 'public.logistics_site_delivery_reverse(uuid,uuid,text)', 'EXECUTE') THEN RAISE EXCEPTION 'Reversal callable anonymously'; END IF;
  IF has_table_privilege('authenticated', 'public.logistics_delivery_reversals', 'INSERT')
     OR has_table_privilege('authenticated', 'public.logistics_delivery_reversals', 'DELETE')
     OR has_table_privilege('anon', 'public.logistics_delivery_reversals', 'SELECT') THEN RAISE EXCEPTION 'Reversal register writable or public'; END IF;

  SELECT x.trip_id, l.client_id, x.tenant_id, x.id INTO tr, cl, te, did
    FROM public.logistics_load_deliveries x
    JOIN public.logistics_trip_loads l ON l.id = x.load_id AND l.destination_type = 'client'
    JOIN public.logistics_trips t ON t.id = x.trip_id AND t.status = 'delivered'
   WHERE public.tenant_write_allowed(x.tenant_id)
     AND NOT EXISTS (SELECT 1 FROM public.logistics_delivery_notes dn JOIN public.logistics_delivery_note_signatures s ON s.note_id = dn.id AND s.role = 'consignee' WHERE dn.trip_id = x.trip_id AND dn.client_id = l.client_id AND dn.superseded_at IS NULL)
     AND NOT EXISTS (SELECT 1 FROM public.b2b_consumptions c JOIN public.b2b_invoice_lines il ON il.consumption_id = c.id WHERE c.delivery_id = x.id)
   ORDER BY x.delivered_at DESC LIMIT 1;
  IF tr IS NULL THEN RAISE NOTICE 'SKIP: no regression delivery'; RAISE EXCEPTION 'rollback' USING ERRCODE = 'Z0001'; END IF;
  SELECT count(*), jsonb_agg(jsonb_build_object('load_id', l.id, 'qty_delivered', l.qty_litres)) INTO n0, lines
    FROM public.logistics_trip_loads l WHERE l.trip_id = tr AND l.destination_type = 'client' AND l.client_id = cl;

  -- History stays immutable outside the audited action.
  BEGIN
    DELETE FROM public.logistics_load_deliveries WHERE id = did;
    RAISE EXCEPTION 'Direct delete accepted' USING ERRCODE = 'Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'Historique immuable' THEN RAISE; END IF; END;

  -- A user without the validation right is refused.
  SELECT pr.user_id INTO plain FROM public.profiles pr
   WHERE pr.tenant_id = te AND NOT EXISTS (SELECT 1 FROM public.platform_admins x WHERE x.user_id = pr.user_id)
     AND NOT EXISTS (SELECT 1 FROM public.user_role_assignments a JOIN public.role_permissions rp ON rp.role_id = a.role_id
       JOIN public.permissions p ON p.id = rp.permission_id WHERE a.user_id = pr.user_id AND p.code = 'supplies.validate') LIMIT 1;
    IF plain IS NOT NULL THEN
  PERFORM set_config('request.jwt.claim.sub', plain::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', plain, 'role', 'authenticated')::text, true);
  BEGIN
    PERFORM public.logistics_site_delivery_reverse(tr, cl, 'ZZ regression');
    RAISE EXCEPTION 'Reversal accepted without right' USING ERRCODE = 'Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Droit supplies.validate requis%' AND SQLERRM <> 'Transport introuvable' THEN RAISE; END IF; END;
  END IF;

  SELECT user_id INTO adm FROM public.platform_admins LIMIT 1;
  PERFORM set_config('request.jwt.claim.sub', adm::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  BEGIN
    PERFORM public.logistics_site_delivery_reverse(tr, cl, '  ');
    RAISE EXCEPTION 'Reversal accepted without reason' USING ERRCODE = 'Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'Un motif est obligatoire' THEN RAISE; END IF; END;

  -- A designated consignee without a signature does not block the reversal.
  PERFORM 1 FROM public.logistics_delivery_notes dn WHERE dn.trip_id = tr AND dn.client_id = cl AND dn.superseded_at IS NULL AND dn.consignee_user IS NOT NULL;
  IF NOT FOUND THEN RAISE NOTICE 'No designated consignee on the regression note'; END IF;
  n := public.logistics_site_delivery_reverse(tr, cl, 'ZZ regression');
  IF n <> n0 THEN RAISE EXCEPTION 'Reversed % of % compartments', n, n0; END IF;
  IF EXISTS (SELECT 1 FROM public.logistics_load_deliveries x JOIN public.logistics_trip_loads l ON l.id = x.load_id WHERE x.trip_id = tr AND l.client_id = cl) THEN RAISE EXCEPTION 'Delivery still present'; END IF;
  IF EXISTS (SELECT 1 FROM public.b2b_consumptions WHERE delivery_id = did) THEN RAISE EXCEPTION 'Valuation still present'; END IF;
  IF (SELECT count(*) FROM public.logistics_delivery_reversals WHERE trip_id = tr AND client_id = cl AND reason = 'ZZ regression') <> n0 THEN RAISE EXCEPTION 'Reversal register incomplete'; END IF;
  IF (SELECT status FROM public.logistics_trips WHERE id = tr) <> 'unloading' THEN RAISE EXCEPTION 'Trip not reopened'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.logistics_trip_events WHERE trip_id = tr AND action = 'site_delivery_reverse') THEN RAISE EXCEPTION 'Trip event missing'; END IF;
  BEGIN
    PERFORM public.logistics_site_delivery_reverse(tr, cl, 'ZZ regression');
    RAISE EXCEPTION 'Second reversal accepted' USING ERRCODE = 'Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Aucune livraison confirmée%' THEN RAISE; END IF; END;

  -- The site can be received again and the trip closes itself once every site is confirmed.
  PERFORM public.logistics_confirm_site(tr, lines);
  IF (SELECT count(*) FROM public.logistics_load_deliveries x JOIN public.logistics_trip_loads l ON l.id = x.load_id WHERE x.trip_id = tr AND l.client_id = cl) <> n0 THEN RAISE EXCEPTION 'Site not received again'; END IF;
  IF (SELECT status FROM public.logistics_trips WHERE id = tr) <> 'delivered' THEN RAISE EXCEPTION 'Trip not closed after new reception'; END IF;
  RAISE EXCEPTION 'rollback' USING ERRCODE = 'Z0001';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN RAISE NOTICE 'PASS'; END;
END $tests$;
