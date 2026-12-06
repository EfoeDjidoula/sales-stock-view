ALTER TABLE public.logistics_delivery_notes ADD COLUMN superseded_at timestamptz, ADD COLUMN correction_of uuid REFERENCES public.logistics_delivery_notes(id), ADD COLUMN correction_reason text;
CREATE OR REPLACE FUNCTION public.logistics_loads_lock() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF current_setting('lumatek.load_correction',true)='1' AND TG_OP='UPDATE' AND auth.uid() IS NOT NULL AND public.has_permission(auth.uid(),'supplies.validate') THEN
  IF NEW.id<>OLD.id OR NEW.trip_id<>OLD.trip_id OR NEW.tenant_id<>OLD.tenant_id OR NEW.country_id<>OLD.country_id OR EXISTS(SELECT 1 FROM logistics_load_deliveries WHERE load_id=OLD.id) OR EXISTS(SELECT 1 FROM logistics_discharges WHERE load_id=OLD.id) THEN RAISE EXCEPTION 'Réception confirmée ou identité du compartiment non modifiable'; END IF;
  RETURN NEW;
 END IF;
 IF EXISTS(SELECT 1 FROM logistics_trips WHERE id=OLD.trip_id AND status NOT IN ('planned','loading')) THEN RAISE EXCEPTION 'Plan de chargement figé'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.logistics_bl_lock() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Bon de livraison non supprimable'; END IF;
 IF current_setting('lumatek.load_correction',true)='1' AND auth.uid() IS NOT NULL AND public.has_permission(auth.uid(),'supplies.validate') AND OLD.superseded_at IS NULL AND NEW.superseded_at IS NOT NULL AND (to_jsonb(NEW)-'superseded_at')=(to_jsonb(OLD)-'superseded_at') THEN RETURN NEW; END IF;
 IF (to_jsonb(NEW)-ARRAY['shipper_user','carrier_user','consignee_user']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['shipper_user','carrier_user','consignee_user']) OR EXISTS(SELECT 1 FROM logistics_delivery_note_signatures WHERE note_id=OLD.id) THEN RAISE EXCEPTION 'Bon de livraison figé'; END IF; RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.depot_lifting_correct_compartments(_id uuid,_lines jsonb,_reason text,_manual_bl text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); be depot_lifting_orders; t logistics_trips; oldplan jsonb; newplan jsonb; x jsonb; l logistics_trip_loads; cp logistics_compartments; who text; affected text[]:=ARRAY[]::text[]; key text; dest record; template jsonb; content jsonb; nid uuid; predecessor uuid; eid uuid:=gen_random_uuid(); vehicle uuid;
BEGIN
 IF uid IS NULL OR NOT public.has_permission(uid,'supplies.validate') THEN RAISE EXCEPTION 'Droit supplies.validate requis'; END IF;
 SELECT * INTO be FROM depot_lifting_orders WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR NOT public.can_access_tenant_country(uid,be.tenant_id,be.country_id) THEN RAISE EXCEPTION 'BE introuvable ou accès refusé'; END IF;
 IF NOT public.tenant_write_allowed(be.tenant_id) OR NOT(public.is_module_enabled(be.tenant_id,be.country_id,'logistique') OR public.is_module_enabled(be.tenant_id,be.country_id,'logistique_avancee')) THEN RAISE EXCEPTION 'Licence ou module indisponible'; END IF;
 SELECT * INTO t FROM logistics_trips WHERE id=be.trip_id FOR UPDATE;
 IF be.status<>'signed' OR t.status NOT IN ('planned','loading','loaded','in_transit','arrived','unloading') THEN RAISE EXCEPTION 'Correction réservée aux BE signés encore en cours'; END IF;
 IF length(btrim(coalesce(_reason,'')))<5 OR length(btrim(coalesce(_manual_bl,'')))=0 THEN RAISE EXCEPTION 'Motif et numéro du BL manuel obligatoires'; END IF;
 IF jsonb_typeof(_lines) IS DISTINCT FROM 'array' OR jsonb_array_length(_lines)=0 THEN RAISE EXCEPTION 'Plan vide'; END IF;
 PERFORM 1 FROM logistics_trip_loads WHERE trip_id=t.id FOR UPDATE;
 SELECT jsonb_agg(to_jsonb(a) ORDER BY a.id) INTO oldplan FROM logistics_trip_loads a WHERE trip_id=t.id;
 IF jsonb_array_length(_lines)<>(SELECT count(*) FROM logistics_trip_loads WHERE trip_id=t.id) OR (SELECT count(DISTINCT z->>'id') FROM jsonb_array_elements(_lines) z)<>jsonb_array_length(_lines) THEN RAISE EXCEPTION 'Tous les compartiments sont requis, sans doublon'; END IF;
 vehicle:=coalesce(t.tanker_id,t.truck_id);
 FOR x IN SELECT * FROM jsonb_array_elements(_lines) LOOP
  SELECT * INTO l FROM logistics_trip_loads WHERE id=(x->>'id')::uuid AND trip_id=t.id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Compartiment hors du BE'; END IF;
  IF (x->>'compartment_id')::uuid IS DISTINCT FROM l.compartment_id THEN RAISE EXCEPTION 'Identité physique du compartiment non modifiable'; END IF;
  IF (x->>'qty_litres')::numeric IS NULL OR (x->>'qty_litres')::numeric<=0 OR (x->>'stop_order')::integer IS NULL OR (x->>'stop_order')::integer<=0 THEN RAISE EXCEPTION 'Quantité et ordre invalides'; END IF;
  IF x->>'destination_type' NOT IN ('station','client') OR x->>'destination_type' IS NULL THEN RAISE EXCEPTION 'Destination invalide'; END IF;
  IF NOT EXISTS(SELECT 1 FROM petroleum_products WHERE id=(x->>'product_id')::uuid AND tenant_id=t.tenant_id AND country_id=t.country_id) THEN RAISE EXCEPTION 'Produit hors périmètre'; END IF;
  IF l.compartment_id IS NOT NULL THEN
   SELECT * INTO cp FROM logistics_compartments WHERE id=l.compartment_id AND vehicle_id=vehicle;
   IF NOT FOUND OR (x->>'qty_litres')::numeric>cp.capacity_litres THEN RAISE EXCEPTION 'Capacité du compartiment dépassée'; END IF;
  END IF;
  IF x->>'destination_type'='station' AND NOT EXISTS(SELECT 1 FROM stations WHERE id=(x->>'station_id')::uuid AND tenant_id=t.tenant_id AND country_id=t.country_id AND public.station_in_my_scope(id)) THEN RAISE EXCEPTION 'Station hors périmètre'; END IF;
  IF x->>'destination_type'='client' AND NOT EXISTS(SELECT 1 FROM clients WHERE id=(x->>'client_id')::uuid AND tenant_id=t.tenant_id AND country_id=t.country_id AND is_active) THEN RAISE EXCEPTION 'Client hors périmètre'; END IF;
  IF ROW(l.product_id,l.qty_litres,l.destination_type,l.station_id,l.client_id,l.stop_order) IS DISTINCT FROM ROW((x->>'product_id')::uuid,(x->>'qty_litres')::numeric,x->>'destination_type',CASE WHEN x->>'destination_type'='station' THEN (x->>'station_id')::uuid END,CASE WHEN x->>'destination_type'='client' THEN (x->>'client_id')::uuid END,(x->>'stop_order')::integer) THEN
   IF EXISTS(SELECT 1 FROM logistics_load_deliveries WHERE load_id=l.id) OR EXISTS(SELECT 1 FROM logistics_discharges WHERE load_id=l.id) THEN RAISE EXCEPTION 'Compartiment déjà réceptionné : annulez la réception par la procédure autorisée'; END IF;
   IF l.station_id IS NOT NULL AND NOT public.station_in_my_scope(l.station_id) THEN RAISE EXCEPTION 'Station d’origine hors périmètre'; END IF;
   affected:=array_append(affected,l.destination_type||':'||coalesce(l.station_id,l.client_id)::text);
   affected:=array_append(affected,(x->>'destination_type')||':'||CASE WHEN x->>'destination_type'='station' THEN x->>'station_id' ELSE x->>'client_id' END);
  END IF;
 END LOOP;
 IF cardinality(affected)=0 THEN RAISE EXCEPTION 'Aucune modification'; END IF;
 IF EXISTS(SELECT 1 FROM (SELECT product_id,sum(qty_litres) qty FROM logistics_trip_loads WHERE trip_id=t.id GROUP BY product_id) a FULL JOIN (SELECT (z->>'product_id')::uuid product_id,sum((z->>'qty_litres')::numeric) qty FROM jsonb_array_elements(_lines) z GROUP BY 1) b USING(product_id) WHERE a.qty IS DISTINCT FROM b.qty) THEN RAISE EXCEPTION 'Le total enlevé doit rester identique pour chaque produit'; END IF;
 SELECT full_name INTO who FROM profiles WHERE user_id=uid;
 PERFORM set_config('lumatek.load_correction','1',true);
 FOR x IN SELECT * FROM jsonb_array_elements(_lines) LOOP
  UPDATE logistics_trip_loads SET product_id=(x->>'product_id')::uuid,qty_litres=(x->>'qty_litres')::numeric,destination_type=x->>'destination_type',station_id=CASE WHEN x->>'destination_type'='station' THEN (x->>'station_id')::uuid END,client_id=CASE WHEN x->>'destination_type'='client' THEN (x->>'client_id')::uuid END,stop_order=(x->>'stop_order')::integer WHERE id=(x->>'id')::uuid AND ROW(product_id,qty_litres,destination_type,station_id,client_id,stop_order) IS DISTINCT FROM ROW((x->>'product_id')::uuid,(x->>'qty_litres')::numeric,x->>'destination_type',CASE WHEN x->>'destination_type'='station' THEN (x->>'station_id')::uuid END,CASE WHEN x->>'destination_type'='client' THEN (x->>'client_id')::uuid END,(x->>'stop_order')::integer);
 END LOOP;
 SELECT jsonb_agg(to_jsonb(a) ORDER BY a.id) INTO newplan FROM logistics_trip_loads a WHERE trip_id=t.id;
 SELECT snapshot INTO template FROM logistics_delivery_notes WHERE trip_id=t.id ORDER BY created_at LIMIT 1;
 IF template IS NOT NULL THEN
  FOR key IN SELECT DISTINCT unnest(affected) LOOP
   SELECT id INTO predecessor FROM logistics_delivery_notes WHERE trip_id=t.id AND superseded_at IS NULL AND (CASE WHEN station_id IS NOT NULL THEN 'station:'||station_id ELSE 'client:'||client_id END)=key ORDER BY created_at DESC LIMIT 1;
   FOR nid IN SELECT id FROM logistics_delivery_notes WHERE trip_id=t.id AND superseded_at IS NULL AND (CASE WHEN station_id IS NOT NULL THEN 'station:'||station_id ELSE 'client:'||client_id END)=key LOOP
    UPDATE logistics_delivery_notes SET superseded_at=now() WHERE id=nid;
    INSERT INTO logistics_delivery_note_events(note_id,action,actor,details) VALUES(nid,'superseded',uid,jsonb_build_object('reason',_reason,'manual_bl',_manual_bl,'correction',eid));
   END LOOP;
   IF EXISTS(SELECT 1 FROM logistics_trip_loads WHERE trip_id=t.id AND destination_type||':'||coalesce(station_id,client_id)::text=key) THEN
    SELECT station_id,client_id INTO dest FROM logistics_trip_loads WHERE trip_id=t.id AND destination_type||':'||coalesce(station_id,client_id)::text=key LIMIT 1;
    SELECT template||jsonb_build_object('site',coalesce((SELECT name FROM stations WHERE id=dest.station_id),(SELECT name FROM clients WHERE id=dest.client_id)),'lines',jsonb_agg(jsonb_build_object('load_id',a.id,'product',p.name,'compartment',c.position,'litres',a.qty_litres) ORDER BY a.stop_order,c.position)) INTO content FROM logistics_trip_loads a JOIN petroleum_products p ON p.id=a.product_id LEFT JOIN logistics_compartments c ON c.id=a.compartment_id WHERE a.trip_id=t.id AND a.destination_type||':'||coalesce(a.station_id,a.client_id)::text=key;
    INSERT INTO logistics_delivery_notes(tenant_id,country_id,trip_id,lifting_id,site_key,station_id,client_id,snapshot,shipper_user,correction_of,correction_reason) VALUES(t.tenant_id,t.country_id,t.id,be.id,key||':R:'||eid::text,dest.station_id,dest.client_id,content,uid,predecessor,btrim(_reason)||' — BL manuel '||btrim(_manual_bl)) RETURNING id INTO nid;
    INSERT INTO logistics_delivery_note_events(note_id,action,actor,details) VALUES(nid,'correction',uid,jsonb_build_object('reason',_reason,'manual_bl',_manual_bl,'correction',eid));
   END IF;
  END LOOP;
 END IF;
 PERFORM set_config('lumatek.load_correction','',true);
 INSERT INTO depot_lifting_events(id,lifting_id,tenant_id,country_id,action,from_status,to_status,reason,data,author_id,author_name) VALUES(eid,be.id,t.tenant_id,t.country_id,'correct_compartments',be.status,be.status,btrim(_reason),jsonb_build_object('before',oldplan,'after',newplan,'manual_bl',btrim(_manual_bl)),uid,who);
 INSERT INTO logistics_trip_events(trip_id,tenant_id,country_id,action,from_status,to_status,reason,data,author_id,author_name) VALUES(t.id,t.tenant_id,t.country_id,'correct_compartments',t.status,t.status,btrim(_reason),jsonb_build_object('before',oldplan,'after',newplan,'manual_bl',btrim(_manual_bl),'correction',eid),uid,who);
 RETURN eid;
END $$;
REVOKE ALL ON FUNCTION public.depot_lifting_correct_compartments(uuid,jsonb,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.depot_lifting_correct_compartments(uuid,jsonb,text,text) TO authenticated;
DO $$ DECLARE s text; BEGIN SELECT pg_get_functiondef('public.logistics_bl_action(text,uuid,jsonb)'::regprocedure) INTO s; s:=replace(s,'SELECT * INTO t FROM logistics_trips WHERE id=n.trip_id;','IF n.superseded_at IS NOT NULL THEN RAISE EXCEPTION ''BL remplacé : utilisez le BL rectificatif''; END IF; SELECT * INTO t FROM logistics_trips WHERE id=n.trip_id;'); EXECUTE s; END $$;