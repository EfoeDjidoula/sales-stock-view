-- Transactional regression suite: every fixture is rolled back in a subtransaction.
DO $$
DECLARE uid uuid:='76bd6bfe-b005-41eb-bbc0-6a53e28ac757'; te uuid; co uuid; cl uuid:=gen_random_uuid(); pr uuid; pr2 uuid;
 dep uuid:=gen_random_uuid(); veh uuid:=gen_random_uuid(); drv uuid:=gen_random_uuid(); pf uuid; po uuid; bo uuid; ol uuid; be uuid; trip uuid; ld uuid;
 ref text:='REGRESSION-'||gen_random_uuid()::text; n bigint; r jsonb; overview jsonb; lines jsonb; q numeric; st uuid; cl2 uuid:=gen_random_uuid(); bo2 uuid; ol2 uuid; bo3 uuid; ol3 uuid; ev uuid;
BEGIN
 SELECT c.tenant_id,c.country_id INTO te,co FROM clients c WHERE c.is_active AND can_access_tenant_country(uid,c.tenant_id,c.country_id) AND is_module_enabled(c.tenant_id,c.country_id,'commandes') AND EXISTS(SELECT 1 FROM petroleum_products p WHERE p.tenant_id=c.tenant_id AND p.country_id=c.country_id AND p.status='active') ORDER BY c.created_at LIMIT 1;
 IF te IS NULL THEN RAISE EXCEPTION 'No authorized fixture scope'; END IF;
 SELECT id INTO st FROM stations WHERE tenant_id=te AND country_id=co AND station_in_my_scope(id) LIMIT 1;
 IF st IS NULL THEN RAISE EXCEPTION 'No station fixture'; END IF;
 SELECT id INTO pr FROM petroleum_products WHERE tenant_id=te AND country_id=co AND status='active' ORDER BY name LIMIT 1;
 SELECT id INTO pr2 FROM petroleum_products WHERE tenant_id=te AND country_id=co AND status='active' AND id<>pr ORDER BY name LIMIT 1;
 SELECT count(*) INTO n FROM stock_movements;
 BEGIN
  PERFORM set_config('request.jwt.claim.sub',uid::text,true);
  INSERT INTO clients(id,tenant_id,country_id,name,user_id) VALUES(cl,te,co,ref,uid);
  INSERT INTO depots(id,tenant_id,country_id,name,code) VALUES(dep,te,co,ref,ref);
  INSERT INTO logistics_vehicles(id,tenant_id,country_id,kind,registration,capacity_litres) VALUES(veh,te,co,'truck',ref,10000);
  INSERT INTO logistics_drivers(id,tenant_id,country_id,full_name) VALUES(drv,te,co,ref);
  pf:=depot_supply_action('create_proforma',jsonb_build_object('tenant_id',te,'country_id',co,'number',ref,'proforma_date',CURRENT_DATE,'depot_id',dep,'lines',jsonb_build_array(jsonb_build_object('product_id',pr,'qty_litres',30000,'unit_price',0))));
  po:=depot_supply_action('issue_order',jsonb_build_object('proforma_id',pf,'beneficiary_name',ref));
  IF EXISTS(SELECT 1 FROM stock_movements WHERE source_kind='depot_purchase' AND source_id=po) THEN RAISE EXCEPTION 'Unpaid PO posted stock'; END IF;
  PERFORM depot_supply_action('set_payment_status',jsonb_build_object('order_id',po,'status','paiement_direct'));
  IF stock_balance_internal('depot',dep,NULL,pr)<>30000 THEN RAISE EXCEPTION 'Paid PO stock failed'; END IF;
  PERFORM depot_stock_sync_internal('depot_purchase',po);
  IF (SELECT count(*) FROM stock_movements WHERE source_kind='depot_purchase' AND source_id=po)<>1 THEN RAISE EXCEPTION 'PO duplicate'; END IF;
  bo:=b2b_customer_order_action('create',te,co,jsonb_build_object('client_id',cl,'reference',ref,'order_date',CURRENT_DATE,'lines',jsonb_build_array(jsonb_build_object('product_id',pr,'ordered_litres',15000))));
  SELECT id INTO ol FROM b2b_customer_order_lines WHERE customer_order_id=bo;
  lines:=jsonb_build_array(jsonb_build_object('product_id',pr,'qty_litres',10000,'destination_type','client','client_id',cl,'stop_order',1,'customer_order_line_id',ol));
  be:=depot_supply_action('create_lifting',jsonb_build_object('tenant_id',te,'country_id',co,'depot_id',dep,'vehicle_id',veh,'driver_id',drv,'lines',lines));
  SELECT trip_id INTO trip FROM depot_lifting_orders WHERE id=be;
  SELECT id INTO ld FROM logistics_trip_loads WHERE trip_id=trip;
  overview:=b2b_customer_order_overview(te,co);
  SELECT x INTO r FROM jsonb_array_elements(overview) x WHERE x->>'id'=ol::text;
  IF (r->>'reserved_litres')::numeric<>10000 OR (r->>'delivered_litres')::numeric<>0 OR (r->>'available_litres')::numeric<>5000 THEN RAISE EXCEPTION 'BC reservation failed %',r; END IF;
  IF stock_balance_internal('depot',dep,NULL,pr)<>30000 THEN RAISE EXCEPTION 'Draft BE posted exit'; END IF;
  BEGIN
   UPDATE logistics_trip_loads SET qty_litres=16000 WHERE id=ld;
   RAISE EXCEPTION 'Overreservation accepted' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Volume BC disponible dépassé%' THEN RAISE; END IF; END;
  IF pr2 IS NOT NULL THEN BEGIN
   UPDATE logistics_trip_loads SET product_id=pr2 WHERE id=ld;
   RAISE EXCEPTION 'Wrong product accepted' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'BC client incompatible%' THEN RAISE; END IF; END; END IF;
  BEGIN
   PERFORM b2b_customer_order_action('close',te,co,jsonb_build_object('id',bo,'reason','Test fermeture'));
   RAISE EXCEPTION 'Active reservation closed' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Livraisons réservées%' THEN RAISE; END IF; END;
  PERFORM depot_supply_action('sign_lifting',jsonb_build_object('lifting_id',be,'signature_png','data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8ioAAAAASUVORK5CYII='));
  -- Only test-created BE and orders are changed; rollback removes all fixtures.
  SELECT jsonb_agg(to_jsonb(l)) INTO lines FROM logistics_trip_loads l WHERE trip_id=trip;
  BEGIN UPDATE logistics_trip_loads SET customer_order_line_id=NULL WHERE id=ld;
   RAISE EXCEPTION 'Direct link removal accepted' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Lien BC client non supprimable%' THEN RAISE; END IF; END;
  lines:=jsonb_build_array((lines->0)||jsonb_build_object('destination_type','station','station_id',st,'client_id',NULL,'customer_order_line_id',NULL));
  ev:=depot_lifting_correct_compartments(be,lines,'Test passage vers station','REG-STATION');
  IF NOT EXISTS(SELECT 1 FROM logistics_trip_loads WHERE id=ld AND destination_type='station' AND station_id=st AND customer_order_line_id IS NULL) THEN RAISE EXCEPTION 'Station link not cleared'; END IF;
  IF NOT EXISTS(SELECT 1 FROM depot_lifting_events WHERE id=ev AND data->'before'->0->>'customer_order_line_id'=ol::text AND data->'after'->0->>'customer_order_line_id' IS NULL) THEN RAISE EXCEPTION 'Link history missing'; END IF;
  SELECT x INTO r FROM jsonb_array_elements(b2b_customer_order_overview(te,co)) x WHERE x->>'id'=ol::text;
  IF (r->>'available_litres')::numeric<>15000 THEN RAISE EXCEPTION 'Original PO reservation not released %',r; END IF;
  INSERT INTO clients(id,tenant_id,country_id,name,user_id) VALUES(cl2,te,co,ref||'-SITE2',uid);
  bo2:=b2b_customer_order_action('create',te,co,jsonb_build_object('client_id',cl2,'reference',ref||'-PO2','order_date',CURRENT_DATE,'lines',jsonb_build_array(jsonb_build_object('product_id',pr,'ordered_litres',15000))));
  SELECT id INTO ol2 FROM b2b_customer_order_lines WHERE customer_order_id=bo2;
  lines:=jsonb_build_array((lines->0)||jsonb_build_object('destination_type','client','station_id',NULL,'client_id',cl2,'customer_order_line_id',ol));
  BEGIN PERFORM depot_lifting_correct_compartments(be,lines,'Test commande incompatible','REG-WRONG'); RAISE EXCEPTION 'Wrong client PO accepted' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'BC client incompatible%' THEN RAISE; END IF; END;
  lines:=jsonb_build_array((lines->0)||jsonb_build_object('customer_order_line_id',ol2));
  ev:=depot_lifting_correct_compartments(be,lines,'Test nouveau site et BC','REG-SITE2');
  IF NOT EXISTS(SELECT 1 FROM logistics_trip_loads WHERE id=ld AND client_id=cl2 AND customer_order_line_id=ol2) THEN RAISE EXCEPTION 'New compatible PO not set'; END IF;
  bo3:=b2b_customer_order_action('create',te,co,jsonb_build_object('client_id',cl2,'reference',ref||'-PO3','order_date',CURRENT_DATE,'lines',jsonb_build_array(jsonb_build_object('product_id',pr,'ordered_litres',15000))));
  SELECT id INTO ol3 FROM b2b_customer_order_lines WHERE customer_order_id=bo3;
  lines:=jsonb_build_array((lines->0)||jsonb_build_object('customer_order_line_id',ol3));
  ev:=depot_lifting_correct_compartments(be,lines,'Test changement du BC seul','REG-PO3');
  IF NOT EXISTS(SELECT 1 FROM logistics_trip_loads WHERE id=ld AND client_id=cl2 AND customer_order_line_id=ol3) THEN RAISE EXCEPTION 'PO-only correction not written'; END IF;
  IF NOT EXISTS(SELECT 1 FROM depot_lifting_events WHERE id=ev AND data->'before'->0->>'customer_order_line_id'=ol2::text AND data->'after'->0->>'customer_order_line_id'=ol3::text) THEN RAISE EXCEPTION 'PO-only history missing'; END IF;
  INSERT INTO logistics_load_deliveries(tenant_id,country_id,trip_id,load_id,qty_delivered,author_id) VALUES(te,co,trip,ld,10000,uid);
  lines:=jsonb_build_array((lines->0)||jsonb_build_object('customer_order_line_id',ol));
  BEGIN PERFORM depot_lifting_correct_compartments(be,lines,'Test réception verrouillée','REG-LOCKED'); RAISE EXCEPTION 'Received compartment changed' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Compartiment déjà réceptionné%' THEN RAISE; END IF; END;
  RAISE EXCEPTION 'Fixtures successfully tested, roll back' USING ERRCODE='Z0001';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM stock_movements WHERE depot_id=dep) OR EXISTS(SELECT 1 FROM b2b_customer_orders WHERE reference=ref) OR EXISTS(SELECT 1 FROM depots WHERE id=dep) THEN RAISE EXCEPTION 'Regression fixtures leaked'; END IF;
END $$;
