-- Privileged regression checks for mobile push alerts (run as a verification migration). Every change is rolled back by the inner block.
DO $tests$
DECLARE u1 uuid; u2 uuid; e uuid; d date; trip uuid; mgr uuid; n int; o record; bad text;
  tok text := 'fGc1:APA91b-regression_check';
  long_tok text := 'fcm:' || (SELECT string_agg(md5(i::text), '') FROM generate_series(1, 127) i) || repeat('z', 28);
BEGIN
 BEGIN
  IF has_function_privilege('authenticated', 'public.push_enqueue(text,uuid,uuid[],jsonb)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.push_claim(integer)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.register_push_device(text,text,text)', 'EXECUTE')
     OR has_table_privilege('authenticated', 'public.push_outbox', 'SELECT')
     OR has_table_privilege('authenticated', 'public.push_dispatch_config', 'SELECT')
     OR has_table_privilege('authenticated', 'public.push_devices', 'INSERT') THEN
    RAISE EXCEPTION 'Push internals reachable by signed-in users';
  END IF;

  SELECT ie.id, ie.user_id, ie.entry_date INTO e, u1, d FROM public.index_entries ie
    WHERE ie.status = 'pre_enregistre' AND ie.user_id IS NOT NULL ORDER BY ie.entry_date DESC LIMIT 1;
  SELECT pr.user_id INTO u2 FROM public.profiles pr WHERE pr.user_id <> u1 LIMIT 1;
  IF e IS NULL OR u2 IS NULL THEN RAISE EXCEPTION 'No regression data'; END IF;

  -- Registration: own account only, token moves between accounts, wrong account cannot remove it.
  PERFORM set_config('request.jwt.claim.sub', u1::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  PERFORM public.register_push_device(tok, 'ios', 'en');
  IF NOT EXISTS (SELECT 1 FROM public.push_devices WHERE token = tok AND user_id = u1 AND lang = 'en' AND platform = 'ios') THEN
    RAISE EXCEPTION 'Device not registered'; END IF;
  -- Firebase tokens: any non-empty text without whitespace, 4096 characters at most.
  FOREACH bad IN ARRAY ARRAY['', '   ', 'has space', E'line\nbreak', repeat('a', 4097)] LOOP
    BEGIN PERFORM public.register_push_device(bad, 'android', 'fr'); RAISE EXCEPTION 'Invalid token accepted';
    EXCEPTION WHEN OTHERS THEN IF SQLERRM = 'Invalid token accepted' THEN RAISE; END IF; END;
  END LOOP;
  PERFORM public.register_push_device(long_tok, 'android', 'fr');
  PERFORM public.register_push_device('  ' || long_tok || ' ', 'android', 'en');
  SELECT count(*) INTO n FROM public.push_devices WHERE token = long_tok AND user_id = u1 AND lang = 'en';
  IF n <> 1 THEN RAISE EXCEPTION 'Long Firebase token not stored once, got %', n; END IF;
  PERFORM public.unregister_push_device(long_tok);
  IF EXISTS (SELECT 1 FROM public.push_devices WHERE token = long_tok) THEN RAISE EXCEPTION 'Long token not removed'; END IF;
  BEGIN PERFORM public.register_push_device(tok, 'windows', 'fr'); RAISE EXCEPTION 'Invalid platform accepted';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM = 'Invalid platform accepted' THEN RAISE; END IF; END;
  PERFORM set_config('request.jwt.claim.sub', u2::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  PERFORM public.unregister_push_device(tok);
  IF NOT EXISTS (SELECT 1 FROM public.push_devices WHERE token = tok AND user_id = u1) THEN RAISE EXCEPTION 'Other account removed a device'; END IF;
  PERFORM public.register_push_device(tok, 'android', 'fr');
  SELECT count(*) INTO n FROM public.push_devices WHERE token = tok;
  IF n <> 1 OR NOT EXISTS (SELECT 1 FROM public.push_devices WHERE token = tok AND user_id = u2 AND lang = 'fr') THEN
    RAISE EXCEPTION 'Token did not change account'; END IF;
  PERFORM set_config('request.jwt.claim.sub', u1::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  PERFORM public.register_push_device(tok, 'ios', 'fr');

  -- Rejected then validated entry: one alert per state change, to the entry's author.
  PERFORM set_config('lumatek.index_validate', 'on', true);
  UPDATE public.index_entries SET status = 'rejete', rejection_reason = '  Index incohérent ' WHERE id = e;
  UPDATE public.index_entries SET status = 'rejete', rejection_reason = 'Index incohérent' WHERE id = e;
  SELECT count(*) INTO n FROM public.push_outbox WHERE entity_id = e;
  IF n <> 1 THEN RAISE EXCEPTION 'Expected one rejection alert, got %', n; END IF;
  SELECT * INTO o FROM public.push_outbox WHERE entity_id = e;
  IF o.kind <> 'rejected' OR o.recipients <> ARRAY[u1] OR o.payload->>'reason' <> 'Index incohérent'
     OR o.payload->>'date' <> to_char(d, 'YYYY-MM-DD') OR (o.payload->>'at')::bigint < 1700000000000 THEN
    RAISE EXCEPTION 'Wrong rejection alert: %', row_to_json(o); END IF;
  UPDATE public.index_entries SET status = 'pre_enregistre' WHERE id = e;
  UPDATE public.index_entries SET status = 'valide' WHERE id = e;
  IF NOT EXISTS (SELECT 1 FROM public.push_outbox WHERE entity_id = e AND kind = 'validated' AND payload->'reason' = 'null'::jsonb) THEN
    RAISE EXCEPTION 'Missing validation alert'; END IF;
  SELECT count(*) INTO n FROM public.push_outbox WHERE entity_id = e;
  IF n <> 2 THEN RAISE EXCEPTION 'Expected two entry alerts, got %', n; END IF;
  PERFORM set_config('lumatek.index_validate', '', true);

  -- Arrived truck: managers assigned to the delivered stations, once per trip.
  SELECT t.id, sa.user_id INTO trip, mgr FROM public.logistics_trips t
    JOIN public.logistics_trip_loads l ON l.trip_id = t.id
    JOIN public.station_assignments sa ON sa.station_id = l.station_id
    WHERE t.status IN ('in_transit','arrived','unloading','delivered') LIMIT 1;
  IF trip IS NULL THEN RAISE EXCEPTION 'No trip towards an assigned station'; END IF;
  PERFORM set_config('request.jwt.claim.sub', mgr::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', mgr, 'role', 'authenticated')::text, true);
  PERFORM public.register_push_device('fGc2:APA91b-regression_manager', 'android', 'fr');
  UPDATE public.logistics_trips SET status = 'in_transit' WHERE id = trip AND status <> 'in_transit';
  UPDATE public.logistics_trips SET status = 'arrived' WHERE id = trip;
  UPDATE public.logistics_trips SET status = 'in_transit' WHERE id = trip;
  UPDATE public.logistics_trips SET status = 'arrived' WHERE id = trip;
  SELECT count(*) INTO n FROM public.push_outbox WHERE kind = 'truck' AND entity_id = trip;
  IF n <> 1 THEN RAISE EXCEPTION 'Expected one truck alert, got %', n; END IF;
  SELECT * INTO o FROM public.push_outbox WHERE kind = 'truck' AND entity_id = trip;
  IF NOT (mgr = ANY (o.recipients)) OR o.payload->>'trip_id' <> trip::text OR NOT (o.payload ? 'truck') OR NOT (o.payload ? 'reference') THEN
    RAISE EXCEPTION 'Wrong truck alert: %', row_to_json(o); END IF;

  IF EXISTS (SELECT 1 FROM public.push_outbox WHERE delivered_devices <> '{}') THEN RAISE EXCEPTION 'New alerts must start with no served phone'; END IF;

  -- Sign-out removes the phone.
  PERFORM public.unregister_push_device('fGc2:APA91b-regression_manager');
  IF EXISTS (SELECT 1 FROM public.push_devices WHERE token = 'fGc2:APA91b-regression_manager') THEN RAISE EXCEPTION 'Device not removed'; END IF;

  RAISE EXCEPTION 'rollback' USING ERRCODE = 'P0999';
 EXCEPTION WHEN SQLSTATE 'P0999' THEN RAISE NOTICE 'PASS';
 END;
END $tests$;
