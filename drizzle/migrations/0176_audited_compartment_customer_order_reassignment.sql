DO $migration$
DECLARE s text; old text; new text;
BEGIN
 s:=pg_get_functiondef('public.customer_order_load_guard()'::regprocedure);
 old:='IF TG_OP=''UPDATE'' AND OLD.customer_order_line_id IS NOT NULL THEN RAISE EXCEPTION ''Lien BC client non supprimable''; END IF;';
 new:='IF TG_OP=''UPDATE'' AND OLD.customer_order_line_id IS NOT NULL AND NOT (NEW.destination_type=''station'' AND current_setting(''lumatek.load_correction'',true)=''1'' AND NOT EXISTS(SELECT 1 FROM public.logistics_load_deliveries WHERE load_id=OLD.id) AND NOT EXISTS(SELECT 1 FROM public.logistics_discharges WHERE load_id=OLD.id)) THEN RAISE EXCEPTION ''Lien BC client non supprimable''; END IF;
 IF TG_OP=''UPDATE'' AND NEW.destination_type=''client'' AND current_setting(''lumatek.load_correction'',true)=''1'' AND (OLD.customer_order_line_id IS NOT NULL OR ROW(OLD.client_id,OLD.product_id,OLD.destination_type) IS DISTINCT FROM ROW(NEW.client_id,NEW.product_id,NEW.destination_type)) THEN RAISE EXCEPTION ''Sélectionnez le bon de commande du client''; END IF;';
 IF position(old in s)=0 THEN RAISE EXCEPTION 'Null-link guard insertion missing'; END IF;
 s:=replace(s,old,new);
 old:='IF TG_OP=''UPDATE'' AND OLD.customer_order_line_id IS DISTINCT FROM NEW.customer_order_line_id THEN RAISE EXCEPTION ''Lien BC client figé : annulez le BE non chargé''; END IF;';
 new:='IF TG_OP=''UPDATE'' AND OLD.customer_order_line_id IS DISTINCT FROM NEW.customer_order_line_id AND NOT (current_setting(''lumatek.load_correction'',true)=''1'' AND NOT EXISTS(SELECT 1 FROM public.logistics_load_deliveries WHERE load_id=OLD.id) AND NOT EXISTS(SELECT 1 FROM public.logistics_discharges WHERE load_id=OLD.id)) THEN RAISE EXCEPTION ''Lien BC client figé : annulez le BE non chargé''; END IF;';
 IF position(old in s)=0 THEN RAISE EXCEPTION 'Frozen-link guard insertion missing'; END IF;
 EXECUTE replace(s,old,new);
 s:=pg_get_functiondef('public.depot_lifting_correct_compartments(uuid,jsonb,text,text)'::regprocedure);
 old:='WHERE id IN (SELECT customer_order_line_id FROM logistics_trip_loads WHERE trip_id=t.id) ORDER BY id FOR UPDATE;';
 new:='WHERE id IN (SELECT customer_order_line_id FROM logistics_trip_loads WHERE trip_id=t.id UNION SELECT nullif(z->>''customer_order_line_id'','''')::uuid FROM jsonb_array_elements(_lines) z) ORDER BY id FOR UPDATE;';
 IF position(old in s)=0 THEN RAISE EXCEPTION 'Order lock insertion missing'; END IF;
 s:=replace(s,old,new);
 -- Normalize the requested link before comparing or writing. Legacy callers retain an unchanged compatible link.
 old:='IF NOT FOUND THEN RAISE EXCEPTION ''Compartiment hors du BE''; END IF;';
 new:=old||'
 x:=x||jsonb_build_object(''customer_order_line_id'',CASE WHEN x->>''destination_type''=''station'' THEN NULL::uuid WHEN x ? ''customer_order_line_id'' THEN nullif(x->>''customer_order_line_id'','''')::uuid ELSE l.customer_order_line_id END);';
 IF position(old in s)=0 THEN RAISE EXCEPTION 'Normalization insertion missing'; END IF;
 s:=replace(s,old,new);
 s:=replace(s,'ROW(l.product_id,l.qty_litres,l.destination_type,l.station_id,l.client_id,l.stop_order)','ROW(l.product_id,l.qty_litres,l.destination_type,l.station_id,l.client_id,l.stop_order,l.customer_order_line_id)');
 s:=replace(s,'(x->>''stop_order'')::integer) THEN','(x->>''stop_order'')::integer,nullif(x->>''customer_order_line_id'','''')::uuid) THEN');
 old:='UPDATE logistics_trip_loads SET product_id=';
 new:='UPDATE logistics_trip_loads SET customer_order_line_id=CASE WHEN x->>''destination_type''=''station'' THEN NULL::uuid WHEN x ? ''customer_order_line_id'' THEN nullif(x->>''customer_order_line_id'','''')::uuid ELSE customer_order_line_id END,product_id=';
 IF position(old in s)=0 THEN RAISE EXCEPTION 'Link write insertion missing'; END IF;
 s:=replace(s,old,new);
 s:=replace(s,'ROW(product_id,qty_litres,destination_type,station_id,client_id,stop_order)','ROW(product_id,qty_litres,destination_type,station_id,client_id,stop_order,customer_order_line_id)');
 s:=replace(s,'(x->>''stop_order'')::integer);','(x->>''stop_order'')::integer,CASE WHEN x->>''destination_type''=''station'' THEN NULL::uuid WHEN x ? ''customer_order_line_id'' THEN nullif(x->>''customer_order_line_id'','''')::uuid ELSE customer_order_line_id END);');
 EXECUTE s;
END $migration$;