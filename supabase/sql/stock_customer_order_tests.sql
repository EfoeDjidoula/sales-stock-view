-- Read permission necessary for the customer-order client picker; existing scope/module gates remain.
ALTER POLICY "Clients visible by permission" ON public.clients USING (
 ((select auth.uid())=user_id) OR (select is_platform_admin((select auth.uid())))
 OR (select has_permission((select auth.uid()),'clients.view')) OR (select has_permission((select auth.uid()),'b2b.view'))
 OR (select has_permission((select auth.uid()),'lifting_orders.view')) OR (select has_permission((select auth.uid()),'transport.view'))
 OR (select has_permission((select auth.uid()),'supplies.view')) OR (select has_permission((select auth.uid()),'delivery_notes.view'))
 OR (select has_permission((select auth.uid()),'orders.view')));

-- Transactional regression suite: every fixture is rolled back in a subtransaction.
DO $$
DECLARE uid uuid:='76bd6bfe-b005-41eb-bbc0-6a53e28ac757'; te uuid; co uuid; cl uuid:=gen_random_uuid(); pr uuid; pr2 uuid;
 dep uuid:=gen_random_uuid(); veh uuid:=gen_random_uuid(); drv uuid:=gen_random_uuid(); pf uuid; po uuid; bo uuid; ol uuid; be uuid; trip uuid; ld uuid;
 ref text:='REGRESSION-'||gen_random_uuid()::text; n bigint; r jsonb; overview jsonb; lines jsonb; q numeric;
BEGIN
 SELECT c.tenant_id,c.country_id INTO te,co FROM clients c WHERE c.is_active AND can_access_tenant_country(uid,c.tenant_id,c.country_id) AND is_module_enabled(c.tenant_id,c.country_id,'commandes') AND EXISTS(SELECT 1 FROM petroleum_products p WHERE p.tenant_id=c.tenant_id AND p.country_id=c.country_id AND p.status='active') ORDER BY c.created_at LIMIT 1;
 IF te IS NULL THEN RAISE EXCEPTION 'No authorized fixture scope'; END IF;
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
  IF stock_balance_internal('depot',dep,NULL,pr)<>20000 THEN RAISE EXCEPTION 'Signed BE exit failed'; END IF;
  PERFORM depot_supply_action('cancel_lifting',jsonb_build_object('lifting_id',be,'reason','Test annulation'));
  IF stock_balance_internal('depot',dep,NULL,pr)<>30000 THEN RAISE EXCEPTION 'Cancelled BE compensation failed'; END IF;
  SELECT x INTO r FROM jsonb_array_elements(b2b_customer_order_overview(te,co)) x WHERE x->>'id'=ol::text;
  IF (r->>'available_litres')::numeric<>15000 THEN RAISE EXCEPTION 'Cancellation failed to release reservation'; END IF;
  PERFORM b2b_customer_order_action('cancel',te,co,jsonb_build_object('id',bo,'reason','Test annulation'));
  -- Receipt fact test on a fresh linked trip (no real fleet or delivery is touched).
  PERFORM b2b_customer_order_action('reopen',te,co,jsonb_build_object('id',bo,'reason','Test reprise'));
  be:=depot_supply_action('create_lifting',jsonb_build_object('tenant_id',te,'country_id',co,'depot_id',dep,'vehicle_id',veh,'driver_id',drv,'lines',lines));
  SELECT trip_id INTO trip FROM depot_lifting_orders WHERE id=be;
  SELECT id INTO ld FROM logistics_trip_loads WHERE trip_id=trip;
  INSERT INTO logistics_load_deliveries(tenant_id,country_id,trip_id,load_id,qty_delivered,author_id) VALUES(te,co,trip,ld,8000,uid);
  SELECT x INTO r FROM jsonb_array_elements(b2b_customer_order_overview(te,co)) x WHERE x->>'id'=ol::text;
  IF (r->>'delivered_litres')::numeric<>8000 OR (r->>'reserved_litres')::numeric<>0 OR (r->>'available_litres')::numeric<>7000 THEN RAISE EXCEPTION 'Confirmed receipt balance failed %',r; END IF;
  -- Unauthenticated overview must fail, not expose client orders.
  PERFORM set_config('request.jwt.claim.sub','',true);
  BEGIN PERFORM b2b_customer_order_overview(te,co); RAISE EXCEPTION 'Anonymous overview accepted' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Accès commandes refusé%' THEN RAISE; END IF; END;
  RAISE EXCEPTION 'Fixtures successfully tested, roll back' USING ERRCODE='Z0001';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM stock_movements WHERE depot_id=dep) OR EXISTS(SELECT 1 FROM b2b_customer_orders WHERE reference=ref) OR EXISTS(SELECT 1 FROM depots WHERE id=dep) THEN RAISE EXCEPTION 'Regression fixtures leaked'; END IF;
END $$;
