-- Privileged regression: all changes are rolled back, including stock compensation.
DO $tests$
DECLARE adm uuid; tr uuid; first_d record; second_d record; r uuid; before_receipts int; proof_count int; st text;
BEGIN
  SELECT user_id INTO adm FROM public.platform_admins LIMIT 1;
  IF adm IS NULL THEN RAISE EXCEPTION 'No regression administrator'; END IF;
  SELECT t.id INTO tr FROM public.logistics_trips t
   WHERE t.status='delivered' AND public.tenant_write_allowed(t.tenant_id)
     AND (SELECT count(*) FROM public.logistics_discharges d WHERE d.trip_id=t.id
       AND NOT EXISTS(SELECT 1 FROM public.index_entries e WHERE e.station_id=d.station_id AND e.entry_date>=coalesce(d.discharge_date,d.created_at::date) AND e.status='valide')
       AND NOT EXISTS(SELECT 1 FROM public.perequation_entries p WHERE p.discharge_id=d.id AND p.status<>'pending')) >= 2
     AND NOT EXISTS(SELECT 1 FROM public.logistics_trip_loads l WHERE l.trip_id=t.id AND l.destination_type='station' AND NOT EXISTS(SELECT 1 FROM public.logistics_discharges d WHERE d.load_id=l.id))
   ORDER BY t.id LIMIT 1;
  IF tr IS NULL THEN RAISE EXCEPTION 'No complete trip with two reversible station receptions'; END IF;
  SELECT * INTO first_d FROM public.logistics_discharges d WHERE d.trip_id=tr
    AND NOT EXISTS(SELECT 1 FROM public.index_entries e WHERE e.station_id=d.station_id AND e.entry_date>=coalesce(d.discharge_date,d.created_at::date) AND e.status='valide')
    AND NOT EXISTS(SELECT 1 FROM public.perequation_entries p WHERE p.discharge_id=d.id AND p.status<>'pending') ORDER BY d.id LIMIT 1;
  SELECT * INTO second_d FROM public.logistics_discharges d WHERE d.trip_id=tr AND d.id<>first_d.id
    AND NOT EXISTS(SELECT 1 FROM public.index_entries e WHERE e.station_id=d.station_id AND e.entry_date>=coalesce(d.discharge_date,d.created_at::date) AND e.status='valide')
    AND NOT EXISTS(SELECT 1 FROM public.perequation_entries p WHERE p.discharge_id=d.id AND p.status<>'pending') ORDER BY d.id LIMIT 1;
  SELECT count(*) INTO before_receipts FROM public.logistics_discharges WHERE trip_id=tr;
  SELECT count(*) INTO proof_count FROM public.logistics_load_deliveries WHERE trip_id=tr;
  BEGIN
    PERFORM set_config('request.jwt.claim.sub',adm::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',adm,'role','authenticated')::text,true);
    IF has_function_privilege('anon','public.logistics_discharge_reverse(uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous reversal allowed'; END IF;
    BEGIN
      PERFORM public.logistics_discharge_reverse(first_d.id,' ');
      RAISE EXCEPTION 'Empty reason allowed' USING ERRCODE='Z0002';
    EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Un motif est obligatoire' THEN RAISE; END IF; END;
    r := public.logistics_discharge_reverse(first_d.id,'Regression mobile reopening');
    IF NOT EXISTS(SELECT 1 FROM public.logistics_trips WHERE id=tr AND status='unloading' AND delivered_at IS NULL AND qty_delivered IS NULL) THEN RAISE EXCEPTION 'Trip not reopened for mobile'; END IF;
    IF EXISTS(SELECT 1 FROM public.logistics_discharges WHERE load_id=first_d.load_id) THEN RAISE EXCEPTION 'Cancelled receipt still present'; END IF;
    IF (SELECT count(*) FROM public.logistics_discharges WHERE trip_id=tr)<>before_receipts-1 THEN RAISE EXCEPTION 'Other receptions changed'; END IF;
    IF (SELECT count(*) FROM public.logistics_load_deliveries WHERE trip_id=tr)<>proof_count THEN RAISE EXCEPTION 'Delivery proof changed'; END IF;
    IF NOT EXISTS(SELECT 1 FROM public.logistics_trip_events WHERE trip_id=tr AND action='discharge_reverse' AND from_status='delivered' AND to_status='unloading' AND data->>'reversal_id'=r::text) THEN RAISE EXCEPTION 'Reopening not audited'; END IF;
    IF NOT EXISTS(SELECT 1 FROM public.logistics_discharge_reversals WHERE id=r AND discharge_id=first_d.id) THEN RAISE EXCEPTION 'Reversal snapshot missing'; END IF;
    -- Reuse the exact mobile list criteria (open trip and missing tank reception).
    IF NOT EXISTS(SELECT 1 FROM public.logistics_trips t JOIN public.logistics_trip_loads l ON l.trip_id=t.id WHERE t.id=tr AND t.status IN ('arrived','unloading') AND l.id=first_d.load_id AND NOT EXISTS(SELECT 1 FROM public.logistics_discharges d WHERE d.load_id=l.id)) THEN RAISE EXCEPTION 'Mobile selection excludes reversed reception'; END IF;
    PERFORM public.logistics_discharge_reverse(second_d.id,'Regression second reversal');
    PERFORM public.logistics_discharge(first_d.load_id,first_d.tank_id,first_d.gauge_before,first_d.gauge_after,'Regression re-reception',first_d.discharge_date);
    SELECT status INTO st FROM public.logistics_trips WHERE id=tr;
    IF st<>'unloading' THEN RAISE EXCEPTION 'Trip closed with another cancelled receipt pending'; END IF;
    PERFORM public.logistics_discharge(second_d.load_id,second_d.tank_id,second_d.gauge_before,second_d.gauge_after,'Regression re-reception',second_d.discharge_date);
    IF (SELECT status FROM public.logistics_trips WHERE id=tr)<>'delivered' THEN RAISE EXCEPTION 'Trip not closed after all receipts restored'; END IF;
    IF (SELECT count(*) FROM public.logistics_discharges WHERE trip_id=tr)<>before_receipts THEN RAISE EXCEPTION 'Receipt count not restored'; END IF;
    IF (SELECT count(*) FROM public.logistics_load_deliveries WHERE trip_id=tr)<>proof_count THEN RAISE EXCEPTION 'Delivery proof duplicated'; END IF;
    RAISE EXCEPTION 'Roll back tests' USING ERRCODE='Z0001';
  EXCEPTION WHEN SQLSTATE 'Z0001' THEN RAISE NOTICE 'PASS: reversal, mobile visibility, multi-reversal closure and re-reception'; END;
  IF NOT EXISTS(SELECT 1 FROM public.logistics_discharges WHERE id=first_d.id) OR NOT EXISTS(SELECT 1 FROM public.logistics_discharges WHERE id=second_d.id) OR (SELECT status FROM public.logistics_trips WHERE id=tr)<>'delivered' THEN RAISE EXCEPTION 'Regression changes leaked'; END IF;
END $tests$;
