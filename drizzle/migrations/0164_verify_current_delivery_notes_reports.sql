-- Exercise the installed report queries against isolated temporary fixtures.
-- Only the authorization preamble is removed from these temporary copies;
-- production functions and access rules are not changed by this test.
DO $test$
DECLARE
 tables text[] := ARRAY['logistics_load_deliveries','logistics_trip_loads','logistics_trips','clients','petroleum_products','logistics_delivery_notes','b2b_consumptions','b2b_invoice_lines','b2b_terms','price_structures','depot_lifting_orders','logistics_discharges','logistics_vehicles','stations','perequation_zones','perequation_rates','perequation_collected_rates','station_assignments'];
 tab text; src text; fn text; result jsonb; te uuid:=gen_random_uuid(); co uuid:=gen_random_uuid(); cl uuid:=gen_random_uuid(); pr uuid:=gen_random_uuid(); tr uuid:=gen_random_uuid(); ld uuid:=gen_random_uuid(); d1 uuid:=gen_random_uuid(); d2 uuid:=gen_random_uuid(); original uuid:=gen_random_uuid(); corrected uuid:=gen_random_uuid();
BEGIN
 FOREACH tab IN ARRAY tables LOOP
  EXECUTE format('CREATE TEMP TABLE %I ON COMMIT DROP AS SELECT * FROM public.%I WITH NO DATA',tab,tab);
 END LOOP;
 FOREACH fn IN ARRAY ARRAY['b2b_site_deliveries','perequation_togo_bordereau'] LOOP
  SELECT pg_get_functiondef(p.oid) INTO STRICT src FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn;
  src:=replace(src,'public.'||fn,'pg_temp.test_'||fn);
  IF fn='b2b_site_deliveries' THEN
   src:=regexp_replace(src,'IF auth.uid\(\) IS NULL.*?END IF;','','s');
  ELSE
   src:=regexp_replace(src,'IF _uid IS NULL.*?END IF;','','s');
  END IF;
  FOREACH tab IN ARRAY tables LOOP
   src:=regexp_replace(src,'(FROM|JOIN) (public\.)?'||tab||'\M','\1 pg_temp.'||tab,'g');
  END LOOP;
  EXECUTE src;
 END LOOP;
 INSERT INTO pg_temp.clients(id,tenant_id,country_id,name) VALUES(cl,te,co,'Site test');
 INSERT INTO pg_temp.petroleum_products(id,tenant_id,country_id,name,code) VALUES(pr,te,co,'Super','super');
 INSERT INTO pg_temp.logistics_trips(id,tenant_id,country_id,reference,status) VALUES(tr,te,co,'TRP-TEST','delivered');
 INSERT INTO pg_temp.logistics_trip_loads(id,tenant_id,country_id,trip_id,client_id,product_id,destination_type) VALUES(ld,te,co,tr,cl,pr,'client');
 INSERT INTO pg_temp.logistics_load_deliveries(id,tenant_id,country_id,trip_id,load_id,qty_delivered,delivered_at) VALUES
 (d1,te,co,tr,ld,9000,'2026-12-20 10:00:00+00'),(d2,te,co,tr,ld,9000,'2026-12-20 11:00:00+00');
 INSERT INTO pg_temp.logistics_delivery_notes(id,tenant_id,country_id,trip_id,client_id,number,created_at,superseded_at,snapshot,superseded_received) VALUES
 (original,te,co,tr,cl,'BL-ORIGINAL','2026-12-18', '2026-12-19','{"original":true}','{"frozen":9000}'),
 (corrected,te,co,tr,cl,'BL-RECTIFICATIF','2026-12-19',NULL,'{"corrected":true}',NULL),
 (gen_random_uuid(),gen_random_uuid(),co,tr,cl,'BL-AUTRE-SOCIETE','2026-12-21',NULL,'{}',NULL);
 result:=pg_temp.test_b2b_site_deliveries(te,co);
 IF jsonb_array_length(result)<>2 OR (SELECT sum((r->>'litres')::numeric) FROM jsonb_array_elements(result) r)<>18000 OR EXISTS(SELECT 1 FROM jsonb_array_elements(result) r WHERE r->>'bl_number'<>'BL-RECTIFICATIF') THEN RAISE EXCEPTION 'TEST: original and corrected BL duplicate receptions or select foreign BL: %',result; END IF;
 IF (SELECT count(DISTINCT r->>'id') FROM jsonb_array_elements(result) r)<>2 THEN RAISE EXCEPTION 'TEST: reception IDs repeated'; END IF;
 result:=pg_temp.test_perequation_togo_bordereau(te,co,'2026-12-20','2026-12-20');
 IF jsonb_array_length(result)<>2 OR EXISTS(SELECT 1 FROM jsonb_array_elements(result) r WHERE r->>'bl_number'<>'BL-RECTIFICATIF') THEN RAISE EXCEPTION 'TEST: Togo uses archived or foreign BL: %',result; END IF;
 -- Defensive choice is deterministic even if legacy data has several current BLs.
 INSERT INTO pg_temp.logistics_delivery_notes(id,tenant_id,country_id,trip_id,client_id,number,created_at) VALUES('ffffffff-ffff-ffff-ffff-ffffffffffff',te,co,tr,cl,'BL-DERNIER','2026-12-19');
 result:=pg_temp.test_b2b_site_deliveries(te,co);
 IF jsonb_array_length(result)<>2 OR EXISTS(SELECT 1 FROM jsonb_array_elements(result) r WHERE r->>'bl_number'<>'BL-DERNIER') THEN RAISE EXCEPTION 'TEST: tied current BLs multiply deliveries'; END IF;
 -- An archived-only BL must not hide an otherwise valid reception.
 UPDATE pg_temp.logistics_delivery_notes SET superseded_at='2026-12-22' WHERE tenant_id=te;
 result:=pg_temp.test_b2b_site_deliveries(te,co);
 IF jsonb_array_length(result)<>2 OR EXISTS(SELECT 1 FROM jsonb_array_elements(result) r WHERE r->>'bl_number' IS NOT NULL) THEN RAISE EXCEPTION 'TEST: missing current BL hides receptions or falls back to archive'; END IF;
 IF (SELECT snapshot FROM pg_temp.logistics_delivery_notes WHERE id=original)<>'{"original":true}'::jsonb OR (SELECT superseded_received FROM pg_temp.logistics_delivery_notes WHERE id=original)<>'{"frozen":9000}'::jsonb THEN RAISE EXCEPTION 'TEST: archive changed'; END IF;
 FOREACH tab IN ARRAY tables LOOP EXECUTE format('DROP TABLE pg_temp.%I',tab); END LOOP;
 DROP FUNCTION pg_temp.test_b2b_site_deliveries(uuid,uuid);
 DROP FUNCTION pg_temp.test_perequation_togo_bordereau(uuid,uuid,date,date);
 RAISE NOTICE 'PASS: unique receptions, 18000 litres, current corrected BL, tenant isolation, deterministic ties, missing BL and preserved archive';
END $test$;