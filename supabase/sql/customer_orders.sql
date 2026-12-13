-- Additive customer commitments, separate from historic procurement orders.
CREATE TABLE public.b2b_customer_orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants(id), country_id uuid NOT NULL REFERENCES countries(id),
 client_id uuid NOT NULL REFERENCES clients(id), reference text NOT NULL, order_date date NOT NULL,
 status text NOT NULL DEFAULT 'active', notes text, created_by uuid, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,country_id,client_id,reference)
);
CREATE INDEX b2b_customer_orders_country_idx ON public.b2b_customer_orders(country_id);
CREATE INDEX b2b_customer_orders_client_idx ON public.b2b_customer_orders(client_id,created_at DESC);
CREATE TABLE public.b2b_customer_order_lines (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_order_id uuid NOT NULL REFERENCES b2b_customer_orders(id),
 tenant_id uuid NOT NULL REFERENCES tenants(id),country_id uuid NOT NULL REFERENCES countries(id),
 product_id uuid NOT NULL REFERENCES petroleum_products(id), ordered_litres numeric NOT NULL,
 UNIQUE(customer_order_id,product_id)
);
CREATE INDEX b2b_customer_order_lines_scope_idx ON public.b2b_customer_order_lines(tenant_id,country_id);
CREATE INDEX b2b_customer_order_lines_country_idx ON public.b2b_customer_order_lines(country_id);
CREATE INDEX b2b_customer_order_lines_product_idx ON public.b2b_customer_order_lines(product_id);
CREATE TABLE public.b2b_customer_order_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_order_id uuid NOT NULL REFERENCES b2b_customer_orders(id),
 tenant_id uuid NOT NULL REFERENCES tenants(id),country_id uuid NOT NULL REFERENCES countries(id),
 action text NOT NULL,reason text,actor_id uuid,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX b2b_customer_order_events_order_idx ON public.b2b_customer_order_events(customer_order_id,created_at);
CREATE INDEX b2b_customer_order_events_scope_idx ON public.b2b_customer_order_events(tenant_id,country_id);
CREATE INDEX b2b_customer_order_events_country_idx ON public.b2b_customer_order_events(country_id);
GRANT SELECT ON public.b2b_customer_orders,public.b2b_customer_order_lines,public.b2b_customer_order_events TO authenticated;
GRANT ALL ON public.b2b_customer_orders,public.b2b_customer_order_lines,public.b2b_customer_order_events TO service_role;
ALTER TABLE public.b2b_customer_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.b2b_customer_order_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.b2b_customer_order_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Customer order read" ON public.b2b_customer_orders FOR SELECT TO authenticated USING(
 can_access_tenant_country((select auth.uid()),tenant_id,country_id) AND is_module_enabled(tenant_id,country_id,'commandes')
 AND ((select has_permission((select auth.uid()),'orders.view')) OR (select has_permission((select auth.uid()),'lifting_orders.view')) OR (select has_permission((select auth.uid()),'b2b.view')) OR (select has_permission((select auth.uid()),'delivery_notes.view'))));
CREATE POLICY "Customer line read" ON public.b2b_customer_order_lines FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM b2b_customer_orders o WHERE o.id=customer_order_id));
CREATE POLICY "Customer event read" ON public.b2b_customer_order_events FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM b2b_customer_orders o WHERE o.id=customer_order_id));

CREATE OR REPLACE FUNCTION public.customer_order_event_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN RAISE EXCEPTION 'Historique BC client immuable'; END $$;
REVOKE ALL ON FUNCTION public.customer_order_event_immutable() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER customer_order_events_lock BEFORE UPDATE OR DELETE ON public.b2b_customer_order_events FOR EACH ROW EXECUTE FUNCTION public.customer_order_event_immutable();

CREATE OR REPLACE FUNCTION public.b2b_customer_order_action(_action text,_tenant uuid,_country uuid,_data jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); oid uuid; o b2b_customer_orders; l jsonb; cid uuid; pid uuid; qty numeric; why text;
BEGIN
 IF uid IS NULL OR NOT can_access_tenant_country(uid,_tenant,_country) THEN RAISE EXCEPTION 'Accès refusé'; END IF;
 IF NOT tenant_write_allowed(_tenant) OR NOT is_module_enabled(_tenant,_country,'commandes') THEN RAISE EXCEPTION 'Licence ou module indisponible'; END IF;
 IF NOT has_permission(uid,CASE WHEN _action='create' THEN 'orders.create' ELSE 'orders.edit' END) THEN RAISE EXCEPTION 'Droit commandes requis'; END IF;
 IF _action='create' THEN
  cid:=(_data->>'client_id')::uuid;
  IF NOT EXISTS(SELECT 1 FROM clients WHERE id=cid AND tenant_id=_tenant AND country_id=_country AND is_active) THEN RAISE EXCEPTION 'Client hors périmètre ou inactif'; END IF;
  IF length(btrim(coalesce(_data->>'reference','')))=0 THEN RAISE EXCEPTION 'Référence BC obligatoire'; END IF;
  IF nullif(_data->>'order_date','') IS NULL OR (_data->>'order_date')::date>CURRENT_DATE THEN RAISE EXCEPTION 'Date BC invalide'; END IF;
  IF jsonb_typeof(_data->'lines') IS DISTINCT FROM 'array' OR jsonb_array_length(_data->'lines')=0 THEN RAISE EXCEPTION 'Au moins un produit'; END IF;
  INSERT INTO b2b_customer_orders(tenant_id,country_id,client_id,reference,order_date,notes,created_by)
  VALUES(_tenant,_country,cid,btrim(_data->>'reference'),(_data->>'order_date')::date,nullif(btrim(_data->>'notes'),''),uid) RETURNING id INTO oid;
  FOR l IN SELECT * FROM jsonb_array_elements(_data->'lines') LOOP
   pid:=(l->>'product_id')::uuid; qty:=(l->>'ordered_litres')::numeric;
   IF qty IS NULL OR qty<=0 OR qty::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Volume commandé strictement positif'; END IF;
   IF NOT EXISTS(SELECT 1 FROM petroleum_products WHERE id=pid AND tenant_id=_tenant AND country_id=_country AND status='active') THEN RAISE EXCEPTION 'Produit hors périmètre'; END IF;
   INSERT INTO b2b_customer_order_lines(customer_order_id,tenant_id,country_id,product_id,ordered_litres) VALUES(oid,_tenant,_country,pid,qty);
  END LOOP;
 ELSIF _action IN ('close','cancel','reopen') THEN
  SELECT * INTO o FROM b2b_customer_orders WHERE id=(_data->>'id')::uuid AND tenant_id=_tenant AND country_id=_country FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'BC client introuvable'; END IF;
  oid:=o.id; why:=btrim(coalesce(_data->>'reason',''));
  IF length(why)<5 THEN RAISE EXCEPTION 'Motif obligatoire (5 caractères minimum)'; END IF;
  PERFORM 1 FROM b2b_customer_order_lines WHERE customer_order_id=oid ORDER BY id FOR UPDATE;
  IF _action<>'reopen' AND EXISTS(SELECT 1 FROM logistics_trip_loads l JOIN b2b_customer_order_lines ol ON ol.id=l.customer_order_line_id JOIN logistics_trips t ON t.id=l.trip_id WHERE ol.customer_order_id=oid AND t.status<>'cancelled' AND NOT EXISTS(SELECT 1 FROM logistics_load_deliveries d WHERE d.load_id=l.id)) THEN RAISE EXCEPTION 'Livraisons réservées encore en cours'; END IF;
  IF _action='cancel' AND EXISTS(SELECT 1 FROM logistics_load_deliveries d JOIN logistics_trip_loads l ON l.id=d.load_id JOIN b2b_customer_order_lines ol ON ol.id=l.customer_order_line_id WHERE ol.customer_order_id=oid) THEN RAISE EXCEPTION 'BC déjà livré : clôturez avec un motif'; END IF;
  IF (_action='reopen' AND o.status='active') OR (_action<>'reopen' AND o.status<>'active') THEN RAISE EXCEPTION 'Transition BC invalide'; END IF;
  UPDATE b2b_customer_orders SET status=CASE _action WHEN 'close' THEN 'closed' WHEN 'cancel' THEN 'cancelled' ELSE 'active' END WHERE id=oid;
 ELSE RAISE EXCEPTION 'Action inconnue'; END IF;
 INSERT INTO b2b_customer_order_events(customer_order_id,tenant_id,country_id,action,reason,actor_id) VALUES(oid,_tenant,_country,_action,why,uid);
 RETURN oid;
END $$;
REVOKE ALL ON FUNCTION public.b2b_customer_order_action(text,uuid,uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.b2b_customer_order_action(text,uuid,uuid,jsonb) TO authenticated;

ALTER TABLE public.logistics_trip_loads ADD COLUMN customer_order_line_id uuid REFERENCES public.b2b_customer_order_lines(id);
CREATE INDEX logistics_load_customer_order_idx ON public.logistics_trip_loads(customer_order_line_id);
CREATE OR REPLACE FUNCTION public.customer_order_load_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE ol b2b_customer_order_lines; o b2b_customer_orders; committed numeric;
BEGIN
 IF NEW.customer_order_line_id IS NULL THEN
  IF TG_OP='INSERT' AND NEW.destination_type='client' THEN RAISE EXCEPTION 'Sélectionnez le bon de commande du client'; END IF;
  IF TG_OP='UPDATE' AND OLD.customer_order_line_id IS NOT NULL THEN RAISE EXCEPTION 'Lien BC client non supprimable'; END IF;
  RETURN NEW;
 END IF;
 SELECT * INTO ol FROM b2b_customer_order_lines WHERE id=NEW.customer_order_line_id FOR UPDATE;
 SELECT * INTO o FROM b2b_customer_orders WHERE id=ol.customer_order_id;
 IF ol.id IS NULL OR o.status<>'active' OR o.tenant_id IS DISTINCT FROM NEW.tenant_id OR o.country_id IS DISTINCT FROM NEW.country_id OR o.client_id IS DISTINCT FROM NEW.client_id OR ol.product_id IS DISTINCT FROM NEW.product_id OR NEW.destination_type<>'client' THEN RAISE EXCEPTION 'BC client incompatible (client, produit, pays ou statut)'; END IF;
 IF NOT is_module_enabled(NEW.tenant_id,NEW.country_id,'commandes') THEN RAISE EXCEPTION 'Module commandes indisponible'; END IF;
 IF TG_OP='UPDATE' AND OLD.customer_order_line_id IS DISTINCT FROM NEW.customer_order_line_id THEN RAISE EXCEPTION 'Lien BC client figé : annulez le BE non chargé'; END IF;
 SELECT coalesce(sum(CASE WHEN d.load_id IS NULL THEN l.qty_litres ELSE d.delivered END),0) INTO committed
 FROM logistics_trip_loads l JOIN logistics_trips t ON t.id=l.trip_id
 LEFT JOIN (SELECT load_id,sum(qty_delivered) delivered FROM logistics_load_deliveries GROUP BY load_id) d ON d.load_id=l.id
 WHERE l.customer_order_line_id=ol.id AND l.id<>NEW.id AND t.status<>'cancelled';
 IF NEW.qty_litres IS NULL OR NEW.qty_litres<=0 OR NEW.qty_litres::text IN ('NaN','Infinity','-Infinity') OR committed+NEW.qty_litres>ol.ordered_litres THEN RAISE EXCEPTION 'Volume BC disponible dépassé : % L disponibles',ol.ordered_litres-committed; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.customer_order_load_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER customer_order_load_before BEFORE INSERT OR UPDATE ON public.logistics_trip_loads FOR EACH ROW EXECUTE FUNCTION public.customer_order_load_guard();

CREATE OR REPLACE FUNCTION public.b2b_customer_order_overview(_tenant uuid,_country uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); result jsonb;
BEGIN
 IF uid IS NULL OR NOT can_access_tenant_country(uid,_tenant,_country) OR NOT is_module_enabled(_tenant,_country,'commandes') OR NOT (has_permission(uid,'orders.view') OR has_permission(uid,'lifting_orders.view') OR has_permission(uid,'b2b.view')) THEN RAISE EXCEPTION 'Accès commandes refusé'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.order_date DESC,x.reference,x.product_name),'[]'::jsonb) INTO result FROM (
  SELECT ol.id,ol.customer_order_id,o.reference,o.order_date,o.status,o.notes,o.client_id,c.name client_name,ol.product_id,p.name product_name,ol.ordered_litres,
   coalesce(s.delivered,0) delivered_litres,coalesce(s.reserved,0) reserved_litres,
   ol.ordered_litres-coalesce(s.delivered,0) remaining_litres,
   ol.ordered_litres-coalesce(s.delivered,0)-coalesce(s.reserved,0) available_litres,
   coalesce(s.deliveries,'[]'::jsonb) deliveries
  FROM b2b_customer_order_lines ol JOIN b2b_customer_orders o ON o.id=ol.customer_order_id JOIN clients c ON c.id=o.client_id JOIN petroleum_products p ON p.id=ol.product_id
  LEFT JOIN LATERAL (
   SELECT sum(coalesce(d.qty,0)) delivered,sum(CASE WHEN d.qty IS NULL THEN l.qty_litres ELSE 0 END) reserved,
     jsonb_agg(jsonb_build_object('load_id',l.id,'trip',t.reference,'planned_litres',l.qty_litres,'delivered_litres',d.qty,'delivered_at',d.dt,'invoice',d.invoice)) deliveries
   FROM logistics_trip_loads l JOIN logistics_trips t ON t.id=l.trip_id
   LEFT JOIN LATERAL (SELECT sum(dd.qty_delivered) qty,max(dd.delivered_at) dt,
       (SELECT max(i.number) FROM logistics_load_deliveries rd JOIN b2b_consumptions bc ON bc.delivery_id=rd.id JOIN b2b_invoice_lines il ON il.consumption_id=bc.id JOIN b2b_invoices i ON i.id=il.invoice_id WHERE rd.load_id=l.id AND i.tenant_id=_tenant AND i.country_id=_country) invoice
     FROM logistics_load_deliveries dd WHERE dd.load_id=l.id) d ON true
   WHERE l.customer_order_line_id=ol.id AND t.status<>'cancelled'
  ) s ON true WHERE o.tenant_id=_tenant AND o.country_id=_country
 ) x;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.b2b_customer_order_overview(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.b2b_customer_order_overview(uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.logistics_set_loads(_trip uuid, _mode text, _lines jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  uid uuid := auth.uid(); r record; veh uuid; cap numeric; tot numeric := 0; l jsonb; c record; nprod int; n int := 0;
BEGIN PERFORM public.rbac_require_permission('transport.set_loads');
  SELECT * INTO r FROM public.logistics_trips WHERE id = _trip FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transport introuvable'; END IF;
  IF NOT public.can_access_tenant_country(uid, r.tenant_id, r.country_id) THEN RAISE EXCEPTION 'Périmètre non autorisé'; END IF;
  IF NOT public.tenant_write_allowed(r.tenant_id) THEN RAISE EXCEPTION 'Licence en lecture seule'; END IF;
  IF NOT public.can_write_module(uid, 'supplies') THEN RAISE EXCEPTION 'Droit supplies requis'; END IF;
  IF EXISTS (SELECT 1 FROM public.depot_lifting_orders b WHERE b.trip_id = _trip) AND COALESCE(current_setting('lumatek.be_write', true), '') <> '1' THEN
    RAISE EXCEPTION 'Plan de chargement fixé par le bon d''enlèvement : annulez le BE et établissez-en un nouveau'; END IF;
  IF r.status NOT IN ('planned','loading') THEN RAISE EXCEPTION 'Plan de chargement figé après le chargement'; END IF;
  IF _mode NOT IN ('mono','mixed') THEN RAISE EXCEPTION 'Mode de chargement invalide'; END IF;
  IF jsonb_typeof(_lines) <> 'array' OR jsonb_array_length(_lines) = 0 THEN RAISE EXCEPTION 'Plan de chargement vide'; END IF;
  veh := COALESCE(r.tanker_id, r.truck_id);
  IF veh IS NULL THEN RAISE EXCEPTION 'Aucun camion / citerne affecté'; END IF;

  PERFORM 1 FROM public.b2b_customer_order_lines WHERE id IN (SELECT NULLIF(x->>'customer_order_line_id','')::uuid FROM jsonb_array_elements(_lines) x) ORDER BY id FOR UPDATE;
  DELETE FROM public.logistics_trip_loads WHERE trip_id = _trip;
  FOR l IN SELECT * FROM jsonb_array_elements(_lines) LOOP
    IF NULLIF(l->>'compartment_id','') IS NOT NULL THEN
      SELECT * INTO c FROM public.logistics_compartments WHERE id = (l->>'compartment_id')::uuid AND vehicle_id = veh;
      IF NOT FOUND THEN RAISE EXCEPTION 'Compartiment étranger au véhicule'; END IF;
      IF (l->>'qty_litres')::numeric <> c.capacity_litres THEN RAISE EXCEPTION 'Compartiment % non chargé à pleine capacité (% L)', c.position, c.capacity_litres; END IF;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.petroleum_products p WHERE p.id = (l->>'product_id')::uuid AND p.tenant_id = r.tenant_id AND p.country_id = r.country_id) THEN RAISE EXCEPTION 'Produit hors périmètre'; END IF;
    IF l->>'destination_type' = 'station' AND NOT EXISTS (SELECT 1 FROM public.stations s WHERE s.id = (l->>'station_id')::uuid AND s.tenant_id = r.tenant_id AND s.country_id = r.country_id) THEN RAISE EXCEPTION 'Station hors périmètre'; END IF;
    IF l->>'destination_type' = 'client' AND NOT EXISTS (SELECT 1 FROM public.clients s WHERE s.id = (l->>'client_id')::uuid AND s.tenant_id = r.tenant_id AND s.country_id = r.country_id AND s.is_active) THEN RAISE EXCEPTION 'Client hors périmètre'; END IF;
    INSERT INTO public.logistics_trip_loads (tenant_id, country_id, trip_id, compartment_id, product_id, qty_litres, destination_type, station_id, client_id, stop_order, customer_order_line_id)
    VALUES (r.tenant_id, r.country_id, _trip, NULLIF(l->>'compartment_id','')::uuid, (l->>'product_id')::uuid, (l->>'qty_litres')::numeric,
      l->>'destination_type', CASE WHEN l->>'destination_type'='station' THEN (l->>'station_id')::uuid END,
      CASE WHEN l->>'destination_type'='client' THEN (l->>'client_id')::uuid END, COALESCE(NULLIF(l->>'stop_order','')::int, 1), NULLIF(l->>'customer_order_line_id','')::uuid);
    tot := tot + (l->>'qty_litres')::numeric; n := n + 1;
  END LOOP;

  IF EXISTS (SELECT 1 FROM public.logistics_compartments WHERE vehicle_id = veh) THEN
    SELECT sum(capacity_litres) INTO cap FROM public.logistics_compartments WHERE vehicle_id = veh;
    IF EXISTS (SELECT compartment_id FROM public.logistics_trip_loads WHERE trip_id = _trip GROUP BY compartment_id HAVING count(*) > 1 OR compartment_id IS NULL) THEN
      RAISE EXCEPTION 'Chaque compartiment doit recevoir une seule ligne (un produit, une destination)'; END IF;
  ELSE
    SELECT capacity_litres INTO cap FROM public.logistics_vehicles WHERE id = veh;
  END IF;
  IF cap IS NULL OR cap <= 0 THEN RAISE EXCEPTION 'Capacité du véhicule non configurée'; END IF;
  IF tot <> cap THEN RAISE EXCEPTION 'Le camion doit être chargé à son volume total : % L prévus pour % L de capacité', tot, cap; END IF;
  SELECT count(DISTINCT product_id) INTO nprod FROM public.logistics_trip_loads WHERE trip_id = _trip;
  IF _mode = 'mono' AND nprod > 1 THEN RAISE EXCEPTION 'Mode mono-produit : un seul produit autorisé'; END IF;

  UPDATE public.logistics_trips SET load_mode = _mode WHERE id = _trip;
  INSERT INTO public.logistics_trip_events (trip_id, tenant_id, country_id, action, from_status, to_status, data, author_id)
  VALUES (_trip, r.tenant_id, r.country_id, 'load_plan', r.status, r.status, jsonb_build_object('mode', _mode, 'total', tot, 'lines', _lines), uid);
  RETURN n;
END $function$
;
CREATE OR REPLACE FUNCTION public.logistics_bl_generate_internal(_trip uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE t logistics_trips; dest record; sid uuid; bid uuid; be depot_lifting_orders; cnt integer:=0; content jsonb; identity jsonb;
BEGIN
 SELECT * INTO t FROM logistics_trips WHERE id=_trip FOR UPDATE;
 IF NOT FOUND OR t.loaded_at IS NULL OR t.status IN ('planned','loading','cancelled') THEN RETURN 0; END IF;
 SELECT * INTO be FROM depot_lifting_orders WHERE trip_id=t.id AND status='signed'; bid := be.id;
 SELECT jsonb_build_object('tenantId',te.id,'companyName',te.name,'legalName',coalesce(nullif(tc.legal_name,''),te.legal_name,te.name),'logoUrl',te.logo_url,'primaryColor',te.primary_color,'secondaryColor',te.secondary_color,'countryName',c.name,'address',coalesce(tc.address,te.address),'phone',coalesce(tc.phone,te.phone),'email',coalesce(tc.email,te.email),'website',te.website,'taxId',coalesce(tc.tax_id,te.tax_id),'bankDetails',coalesce(tc.bank_details,te.bank_details),'currency',coalesce(tc.currency,te.default_currency),'language',te.default_language,'appDescription',te.app_description,'poweredBy',CASE WHEN te.show_powered_by THEN te.powered_by_label ELSE null END) INTO identity FROM tenants te JOIN countries c ON c.id=t.country_id LEFT JOIN tenant_countries tc ON tc.tenant_id=te.id AND tc.country_id=t.country_id WHERE te.id=t.tenant_id;
 FOR dest IN SELECT DISTINCT destination_type,station_id,client_id FROM logistics_trip_loads WHERE trip_id=t.id LOOP
 SELECT jsonb_build_object('site',coalesce(st.name,cl.name),'trip',t.reference,'be',be.number,'truck',(SELECT registration FROM logistics_vehicles WHERE id=t.truck_id),'tanker',(SELECT registration FROM logistics_vehicles WHERE id=t.tanker_id),'driver',(SELECT full_name FROM logistics_drivers WHERE id=t.driver_id),'license',(SELECT license_number FROM logistics_drivers WHERE id=t.driver_id),'loaded_at',t.loaded_at,'brand',identity,'seals',coalesce((SELECT jsonb_agg(serial ORDER BY serial) FROM logistics_seals WHERE trip_id=t.id),'[]'::jsonb),'lines',coalesce((SELECT jsonb_agg(jsonb_build_object('load_id',l.id,'product',p.name,'compartment',cp.position,'litres',l.qty_litres,'customer_order', (SELECT o.reference FROM public.b2b_customer_order_lines ol JOIN public.b2b_customer_orders o ON o.id=ol.customer_order_id WHERE ol.id=l.customer_order_line_id)) ORDER BY l.stop_order,cp.position) FROM logistics_trip_loads l JOIN petroleum_products p ON p.id=l.product_id LEFT JOIN logistics_compartments cp ON cp.id=l.compartment_id WHERE l.trip_id=t.id AND l.station_id IS NOT DISTINCT FROM dest.station_id AND l.client_id IS NOT DISTINCT FROM dest.client_id),'[]'::jsonb)) INTO content FROM (SELECT 1) dummy LEFT JOIN stations st ON st.id=dest.station_id LEFT JOIN clients cl ON cl.id=dest.client_id;
 sid:=null;
 INSERT INTO logistics_delivery_notes(tenant_id,country_id,trip_id,lifting_id,site_key,station_id,client_id,snapshot,shipper_user) VALUES(t.tenant_id,t.country_id,t.id,bid,dest.destination_type||':'||coalesce(dest.station_id,dest.client_id)::text,dest.station_id,dest.client_id,content,be.signed_by) ON CONFLICT(trip_id,site_key) DO NOTHING RETURNING id INTO sid;
 IF sid IS NOT NULL THEN
   cnt:=cnt+1; INSERT INTO logistics_delivery_note_events(note_id,action,actor) VALUES(sid,'generated',auth.uid());
   IF be.signature_png IS NOT NULL AND be.signed_by IS NOT NULL THEN
     INSERT INTO logistics_delivery_note_signatures(note_id,role,signed_by,signer_name,signature_png,decision,signed_at) VALUES(sid,'shipper',be.signed_by,coalesce(be.signed_by_name,'Responsable logistique'),be.signature_png,'signed',coalesce(be.signed_at,now()));
     INSERT INTO logistics_delivery_note_events(note_id,action,actor,details) VALUES(sid,'signed',be.signed_by,jsonb_build_object('role','shipper','decision','signed','source','lifting_order'));
   END IF;
 END IF;
 END LOOP;
 RETURN cnt; END $function$
;
CREATE OR REPLACE FUNCTION public.depot_lifting_correct_compartments(_id uuid, _lines jsonb, _reason text, _manual_bl text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
 PERFORM 1 FROM b2b_customer_order_lines WHERE id IN (SELECT customer_order_line_id FROM logistics_trip_loads WHERE trip_id=t.id) ORDER BY id FOR UPDATE;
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
    UPDATE logistics_delivery_notes SET superseded_received=public.logistics_bl_received(nid),superseded_at=now() WHERE id=nid;
    INSERT INTO logistics_delivery_note_events(note_id,action,actor,details) VALUES(nid,'superseded',uid,jsonb_build_object('reason',_reason,'manual_bl',_manual_bl,'correction',eid));
   END LOOP;
   IF EXISTS(SELECT 1 FROM logistics_trip_loads WHERE trip_id=t.id AND destination_type||':'||coalesce(station_id,client_id)::text=key) THEN
    SELECT station_id,client_id INTO dest FROM logistics_trip_loads WHERE trip_id=t.id AND destination_type||':'||coalesce(station_id,client_id)::text=key LIMIT 1;
    SELECT template||jsonb_build_object('site',coalesce((SELECT name FROM stations WHERE id=dest.station_id),(SELECT name FROM clients WHERE id=dest.client_id)),'lines',jsonb_agg(jsonb_build_object('load_id',a.id,'product',p.name,'compartment',c.position,'litres',a.qty_litres,'customer_order',(SELECT o.reference FROM public.b2b_customer_order_lines ol JOIN public.b2b_customer_orders o ON o.id=ol.customer_order_id WHERE ol.id=a.customer_order_line_id)) ORDER BY a.stop_order,c.position)) INTO content FROM logistics_trip_loads a JOIN petroleum_products p ON p.id=a.product_id LEFT JOIN logistics_compartments c ON c.id=a.compartment_id WHERE a.trip_id=t.id AND a.destination_type||':'||coalesce(a.station_id,a.client_id)::text=key;
    INSERT INTO logistics_delivery_notes(tenant_id,country_id,trip_id,lifting_id,site_key,station_id,client_id,snapshot,shipper_user,correction_of,correction_reason) VALUES(t.tenant_id,t.country_id,t.id,be.id,key||':R:'||eid::text,dest.station_id,dest.client_id,content,uid,predecessor,btrim(_reason)||' — BL manuel '||btrim(_manual_bl)) RETURNING id INTO nid;
    INSERT INTO logistics_delivery_note_events(note_id,action,actor,details) VALUES(nid,'correction',uid,jsonb_build_object('reason',_reason,'manual_bl',_manual_bl,'correction',eid));
   END IF;
  END LOOP;
 END IF;
 PERFORM set_config('lumatek.load_correction','',true);
 INSERT INTO depot_lifting_events(id,lifting_id,tenant_id,country_id,action,from_status,to_status,reason,data,author_id,author_name) VALUES(eid,be.id,t.tenant_id,t.country_id,'correct_compartments',be.status,be.status,btrim(_reason),jsonb_build_object('before',oldplan,'after',newplan,'manual_bl',btrim(_manual_bl)),uid,who);
 INSERT INTO logistics_trip_events(trip_id,tenant_id,country_id,action,from_status,to_status,reason,data,author_id,author_name) VALUES(t.id,t.tenant_id,t.country_id,'correct_compartments',t.status,t.status,btrim(_reason),jsonb_build_object('before',oldplan,'after',newplan,'manual_bl',btrim(_manual_bl),'correction',eid),uid,who);
 RETURN eid;
END $function$
;
