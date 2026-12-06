-- Integration test: all mutations, temporary rights and receptions roll back.
-- Set app.test_user to a temporary Auth user UUID in this transaction before running.
-- Execute through the authorized database tool, not the read-only shell database role.
BEGIN;
DO $test$
DECLARE test_uid uuid := current_setting('app.test_user')::uuid; b depot_lifting_orders; t logistics_trips; pending logistics_trip_loads; frozen logistics_trip_loads; target tanks; plan jsonb; nextplan jsonb; invalid jsonb; cid uuid; nid uuid; oldnote uuid; oldsnap jsonb; oldsigns jsonb; before_stock bigint; rejected boolean;
BEGIN
 SELECT be.* INTO STRICT b FROM depot_lifting_orders be JOIN logistics_trips tr ON tr.id=be.trip_id WHERE be.status='signed' AND tr.status='unloading' AND (SELECT count(*) FROM logistics_trip_loads l WHERE l.trip_id=tr.id AND NOT EXISTS(SELECT 1 FROM logistics_load_deliveries d WHERE d.load_id=l.id))=1 ORDER BY be.created_at DESC LIMIT 1;
 SELECT * INTO STRICT t FROM logistics_trips WHERE id=b.trip_id;
 SELECT * INTO STRICT pending FROM logistics_trip_loads l WHERE l.trip_id=t.id AND NOT EXISTS(SELECT 1 FROM logistics_load_deliveries d WHERE d.load_id=l.id);
 SELECT * INTO STRICT frozen FROM logistics_trip_loads l WHERE l.trip_id=t.id AND EXISTS(SELECT 1 FROM logistics_load_deliveries d WHERE d.load_id=l.id) LIMIT 1;
 SELECT * INTO STRICT target FROM tanks tk WHERE tk.product_id=pending.product_id AND tk.station_id<>pending.station_id AND tk.capacity_liters>=pending.qty_litres AND EXISTS(SELECT 1 FROM stations s WHERE s.id=tk.station_id AND s.tenant_id=t.tenant_id AND s.country_id=t.country_id) LIMIT 1;
 SELECT jsonb_agg(to_jsonb(l) ORDER BY l.id) INTO plan FROM logistics_trip_loads l WHERE l.trip_id=t.id;
 SELECT jsonb_agg(CASE WHEN l->>'id'=pending.id::text THEN l||jsonb_build_object('station_id',target.station_id,'client_id',null,'destination_type','station') ELSE l END ORDER BY l->>'id') INTO nextplan FROM jsonb_array_elements(plan) l;
 PERFORM set_config('request.jwt.claim.sub',test_uid::text,true);
 rejected:=false;
 BEGIN PERFORM depot_lifting_correct_compartments(b.id,nextplan,'Test régularisation','BL-TEST'); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%supplies.validate%' THEN rejected:=true; ELSE RAISE; END IF; END;
 IF NOT rejected THEN RAISE EXCEPTION 'TEST: missing permission was accepted'; END IF;
 PERFORM set_config('request.jwt.claim.sub','',true);
 INSERT INTO platform_admins(user_id) VALUES(test_uid);
 PERFORM set_config('request.jwt.claim.sub',test_uid::text,true);
 SELECT jsonb_agg(CASE WHEN l->>'id'=pending.id::text THEN l||jsonb_build_object('qty_litres',pending.qty_litres-1) ELSE l END) INTO invalid FROM jsonb_array_elements(nextplan) l;
 rejected:=false;
 BEGIN PERFORM depot_lifting_correct_compartments(b.id,invalid,'Test total','BL-TEST'); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%total enlevé%' THEN rejected:=true; ELSE RAISE; END IF; END;
 IF NOT rejected THEN RAISE EXCEPTION 'TEST: altered lifted volume accepted'; END IF;
 SELECT jsonb_agg(CASE WHEN l->>'id'=frozen.id::text THEN l||jsonb_build_object('stop_order',frozen.stop_order+1) ELSE l END) INTO invalid FROM jsonb_array_elements(nextplan) l;
 rejected:=false;
 BEGIN PERFORM depot_lifting_correct_compartments(b.id,invalid,'Test réception figée','BL-TEST'); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%déjà réceptionné%' THEN rejected:=true; ELSE RAISE; END IF; END;
 IF NOT rejected THEN RAISE EXCEPTION 'TEST: confirmed compartment edited'; END IF;
 SELECT id,snapshot INTO STRICT oldnote,oldsnap FROM logistics_delivery_notes WHERE trip_id=t.id AND station_id=pending.station_id AND superseded_at IS NULL LIMIT 1;
 SELECT coalesce(jsonb_agg(to_jsonb(s)),'[]'::jsonb) INTO oldsigns FROM logistics_delivery_note_signatures s WHERE note_id=oldnote;
 SELECT count(*) INTO before_stock FROM stock_movements WHERE tenant_id=t.tenant_id AND country_id=t.country_id;
 cid:=depot_lifting_correct_compartments(b.id,nextplan,'Test de régularisation selon BL papier','BL-TEST');
 IF (SELECT station_id FROM logistics_trip_loads WHERE id=pending.id) IS DISTINCT FROM target.station_id THEN RAISE EXCEPTION 'TEST: destination not updated'; END IF;
 IF (SELECT to_jsonb(l) FROM logistics_trip_loads l WHERE id=frozen.id) IS DISTINCT FROM to_jsonb(frozen) THEN RAISE EXCEPTION 'TEST: confirmed load changed'; END IF;
 IF (SELECT count(*) FROM stock_movements WHERE tenant_id=t.tenant_id AND country_id=t.country_id)<>before_stock THEN RAISE EXCEPTION 'TEST: correction wrote station stock'; END IF;
 IF (SELECT snapshot FROM logistics_delivery_notes WHERE id=oldnote) IS DISTINCT FROM oldsnap OR (SELECT superseded_at FROM logistics_delivery_notes WHERE id=oldnote) IS NULL THEN RAISE EXCEPTION 'TEST: original snapshot not preserved'; END IF;
 IF (SELECT coalesce(jsonb_agg(to_jsonb(s)),'[]'::jsonb) FROM logistics_delivery_note_signatures s WHERE note_id=oldnote) IS DISTINCT FROM oldsigns THEN RAISE EXCEPTION 'TEST: original signatures changed'; END IF;
 SELECT id INTO STRICT nid FROM logistics_delivery_notes WHERE trip_id=t.id AND station_id=target.station_id AND superseded_at IS NULL LIMIT 1;
 IF EXISTS(SELECT 1 FROM logistics_delivery_note_signatures WHERE note_id=nid) THEN RAISE EXCEPTION 'TEST: old signatures copied onto corrected content'; END IF;
 IF NOT EXISTS(SELECT 1 FROM depot_lifting_events WHERE id=cid AND data->>'manual_bl'='BL-TEST') THEN RAISE EXCEPTION 'TEST: missing correction journal'; END IF;
 PERFORM logistics_discharge(pending.id,target.id,0,pending.qty_litres,'TEST rollback',current_date);
 IF (SELECT status FROM logistics_trips WHERE id=t.id)<>'delivered' THEN RAISE EXCEPTION 'TEST: last compartment did not release the truck'; END IF;
 IF (SELECT qty_bl FROM logistics_discharges WHERE load_id=pending.id)<>pending.qty_litres THEN RAISE EXCEPTION 'TEST: wrong stock reception volume'; END IF;
 IF (public.logistics_bl_received(oldnote)->>pending.id::text) IS NOT NULL THEN RAISE EXCEPTION 'TEST: new receipt leaked into archived original'; END IF;
 RAISE NOTICE 'PASS: permission, totals, immutable receptions, BL originals, fresh visas, correction journal, corrected reception and truck release';
END $test$;
ROLLBACK;
