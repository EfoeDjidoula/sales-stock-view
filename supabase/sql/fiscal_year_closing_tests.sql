-- Privileged regression for the annual close. Everything is rolled back by the inner block.
DO $tests$
DECLARE fy fiscal_years; adm uuid; other record; sm jsonb; dz jsonb; res jsonb; e uuid; i int; nid uuid;
BEGIN
  IF has_function_privilege('anon','public.fiscal_year_action(uuid,uuid,uuid,text,jsonb,text)','EXECUTE')
     OR has_function_privilege('authenticated','public.fiscal_year_counts_internal(uuid,uuid,integer)','EXECUTE')
     OR has_function_privilege('authenticated','public.fiscal_year_dossier_internal(uuid,uuid,integer)','EXECUTE') THEN RAISE EXCEPTION 'Closing routines exposed'; END IF;
  SELECT * INTO fy FROM fiscal_years WHERE status='open' AND country_id IS NOT NULL AND EXISTS(SELECT 1 FROM index_entries x WHERE x.tenant_id=fiscal_years.tenant_id AND x.country_id=fiscal_years.country_id AND extract(year FROM x.entry_date)=fiscal_years.year) ORDER BY year LIMIT 1;
  IF fy.id IS NULL THEN RAISE EXCEPTION 'No open fiscal year with entries'; END IF;
  SELECT pr.user_id INTO adm FROM profiles pr WHERE pr.tenant_id=fy.tenant_id
    AND has_permission_impl(pr.user_id,'fiscal_years.edit') AND has_permission_impl(pr.user_id,'fiscal_years.view') AND has_permission_impl(pr.user_id,'fiscal_years.export')
    AND can_access_tenant_country_impl(pr.user_id,fy.tenant_id,fy.country_id) LIMIT 1;
  IF adm IS NULL THEN RAISE EXCEPTION 'No user entitled to close the year'; END IF;
 BEGIN
  PERFORM set_config('request.jwt.claim.sub',adm::text,true);
  PERFORM set_config('request.jwt.claims',json_build_object('sub',adm,'role','authenticated')::text,true);

  sm := fiscal_year_counts_internal(fy.tenant_id,fy.country_id,fy.year);
  FOR i IN 1..29 LOOP IF NOT (sm->'counts') ? i::text THEN RAISE EXCEPTION 'Missing counter %',i; END IF; END LOOP;
  dz := fiscal_year_dossier_internal(fy.tenant_id,fy.country_id,fy.year);
  IF NOT dz ?& ARRAY['stocks','meter_readings','tank_readings','pending_entries','open_trips','customer_orders'] THEN RAISE EXCEPTION 'Incomplete dossier'; END IF;
  res := fiscal_year_checklist(fy.id,fy.tenant_id,fy.country_id);
  IF (res->>'year')::int<>fy.year OR res->'summary'->'counts' IS NULL THEN RAISE EXCEPTION 'Checklist unreadable'; END IF;
  res := fiscal_year_dossier(fy.id,fy.tenant_id,fy.country_id);
  IF res->'data'->'stocks' IS NULL THEN RAISE EXCEPTION 'Dossier unreadable'; END IF;
  IF NOT EXISTS(SELECT 1 FROM fiscal_year_statuses(fy.tenant_id,fy.country_id) s WHERE s.year=fy.year AND s.status='open') THEN RAISE EXCEPTION 'Status list wrong'; END IF;

  -- The status cannot be changed outside the checklist action.
  BEGIN
    UPDATE fiscal_years SET status='closed',closed_at=now() WHERE id=fy.id;
    RAISE EXCEPTION 'Direct close accepted' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Utilisez la checklist%' THEN RAISE; END IF; END;
  -- Saving keeps the confirmations; closing is refused while a blocking point is open or unconfirmed.
  res := fiscal_year_action(fy.id,fy.tenant_id,fy.country_id,'save','{"checked":{"1":true},"notes":{}}'::jsonb);
  IF res->'checklist'->'checked'->'1' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Confirmation not saved'; END IF;
  BEGIN
    PERFORM fiscal_year_action(fy.id,fy.tenant_id,fy.country_id,'close','{"checked":{"1":true},"notes":{}}'::jsonb);
    RAISE EXCEPTION 'Close accepted with open points' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'La clôture annuelle est possible%' AND SQLERRM NOT LIKE 'Confirmez le point%' AND SQLERRM NOT LIKE 'Le point % présente encore%' THEN RAISE; END IF; END;
  BEGIN
    PERFORM fiscal_year_action(fy.id,fy.tenant_id,fy.country_id,'save','{"checked":{"99":true},"notes":{}}'::jsonb);
    RAISE EXCEPTION 'Unknown point accepted' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Confirmation invalide' THEN RAISE; END IF; END;
  -- The readiness rule: every A/B/C point confirmed and at zero, stations without entries justified.
  BEGIN
    PERFORM fiscal_year_ready_internal('{"end_reached":true,"counts":{"2":3},"stations_without_entries":[]}'::jsonb,
      (SELECT jsonb_build_object('checked',jsonb_object_agg(g::text,true),'notes','{}'::jsonb) FROM generate_series(1,15) g));
    RAISE EXCEPTION 'Pending entries did not block' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Le point 2 présente encore%' THEN RAISE; END IF; END;
  BEGIN
    PERFORM fiscal_year_ready_internal('{"end_reached":true,"counts":{"5":1},"stations_without_entries":[{"id":"x","name":"TEST"}]}'::jsonb,
      (SELECT jsonb_build_object('checked',jsonb_object_agg(g::text,true),'notes','{}'::jsonb) FROM generate_series(1,15) g));
    RAISE EXCEPTION 'Unjustified station did not block' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Justifiez la station%' THEN RAISE; END IF; END;
  PERFORM fiscal_year_ready_internal('{"end_reached":true,"counts":{"5":1,"21":300,"23":1900},"stations_without_entries":[{"id":"x","name":"TEST"}]}'::jsonb,
      (SELECT jsonb_build_object('checked',jsonb_object_agg(g::text,true),'notes','{"station_x":"Station fermée en 2026"}'::jsonb) FROM generate_series(1,15) g));

  -- Another company can hold the same year, and closing one never locks the other.
  SELECT tc.tenant_id,tc.country_id INTO other FROM tenant_countries tc WHERE tc.tenant_id<>fy.tenant_id
    AND NOT EXISTS(SELECT 1 FROM fiscal_years f WHERE f.tenant_id=tc.tenant_id AND f.country_id=tc.country_id AND f.year=fy.year) LIMIT 1;
  IF other.tenant_id IS NOT NULL THEN
    INSERT INTO fiscal_years(year,status,created_by,tenant_id,country_id) VALUES(fy.year,'open',adm,other.tenant_id,other.country_id) RETURNING id INTO nid;
  END IF;
  PERFORM set_config('lumatek.fiscal_action',fy.id::text,true);
  UPDATE fiscal_years SET status='closed',closed_at=now(),closing_snapshot=jsonb_build_object('summary',sm,'dossier',dz) WHERE id=fy.id;
  PERFORM set_config('lumatek.fiscal_action','',true);
  IF nid IS NOT NULL THEN
    PERFORM fiscal_assert_writable_internal(other.tenant_id,other.country_id,make_date(fy.year,6,1));
  END IF;
  BEGIN
    PERFORM fiscal_assert_writable_internal(fy.tenant_id,fy.country_id,make_date(fy.year,6,1));
    RAISE EXCEPTION 'Closed year writable' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'L''exercice comptable % est clôturé%' THEN RAISE; END IF; END;
  PERFORM fiscal_assert_writable_internal(fy.tenant_id,fy.country_id,make_date(fy.year+1,1,1));
  SELECT id INTO e FROM index_entries WHERE tenant_id=fy.tenant_id AND country_id=fy.country_id AND extract(year FROM entry_date)=fy.year ORDER BY entry_date DESC LIMIT 1;
  BEGIN
    UPDATE index_entries SET updated_at=now() WHERE id=e;
    RAISE EXCEPTION 'Entry of a closed year changed' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'L''exercice comptable % est clôturé%' THEN RAISE; END IF; END;
  res := fiscal_year_checklist(fy.id,fy.tenant_id,fy.country_id);
  IF (res->>'archived')::boolean IS NOT TRUE OR res->'summary' IS DISTINCT FROM sm THEN RAISE EXCEPTION 'Closed year does not show its frozen summary'; END IF;

  -- Reopening needs a reason and is audited.
  BEGIN
    PERFORM fiscal_year_action(fy.id,fy.tenant_id,fy.country_id,'reopen','{}'::jsonb,'court');
    RAISE EXCEPTION 'Reopen accepted without reason' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Réouverture%' THEN RAISE; END IF; END;
  PERFORM fiscal_year_action(fy.id,fy.tenant_id,fy.country_id,'reopen','{}'::jsonb,'Correction après contrôle annuel');
  IF (SELECT status FROM fiscal_years WHERE id=fy.id)<>'open' THEN RAISE EXCEPTION 'Year not reopened'; END IF;
  IF NOT EXISTS(SELECT 1 FROM audit_logs WHERE action='fiscal_reopen' AND entity_id=fy.id::text) THEN RAISE EXCEPTION 'Reopen not audited'; END IF;
  UPDATE index_entries SET updated_at=now() WHERE id=e;
  RAISE EXCEPTION 'rollback' USING ERRCODE='Z0001';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN RAISE NOTICE 'PASS'; END;
  IF (SELECT status FROM fiscal_years WHERE id=fy.id)<>'open' THEN RAISE EXCEPTION 'Regression changes leaked'; END IF;
END $tests$;
