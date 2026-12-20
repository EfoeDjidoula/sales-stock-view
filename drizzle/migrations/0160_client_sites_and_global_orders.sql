ALTER TABLE public.clients ADD COLUMN parent_client_id uuid REFERENCES public.clients(id);
CREATE INDEX clients_parent_client_idx ON public.clients(parent_client_id);
COMMENT ON COLUMN public.clients.parent_client_id IS 'Compte client principal ; non nul = site de livraison de ce compte';
ALTER TABLE public.b2b_customer_orders ADD COLUMN is_global boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.b2b_customer_orders.is_global IS 'BC global : client_id est le compte principal, livrable sur tous ses sites';

CREATE OR REPLACE FUNCTION public.clients_site_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.parent_client_id IS NOT DISTINCT FROM OLD.parent_client_id AND NEW.tenant_id IS NOT DISTINCT FROM OLD.tenant_id AND NEW.country_id IS NOT DISTINCT FROM OLD.country_id THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND OLD.parent_client_id IS NOT NULL AND EXISTS(
   SELECT 1 FROM logistics_trip_loads l JOIN b2b_customer_order_lines ol ON ol.id=l.customer_order_line_id JOIN b2b_customer_orders o ON o.id=ol.customer_order_id
   WHERE l.client_id=NEW.id AND o.client_id=OLD.parent_client_id) THEN
  RAISE EXCEPTION 'Ce site a déjà des chargements sur un bon de commande global : il ne peut plus changer de compte client';
 END IF;
 IF NEW.parent_client_id IS NULL THEN RETURN NEW; END IF;
 IF NEW.parent_client_id=NEW.id OR NOT EXISTS(SELECT 1 FROM clients p WHERE p.id=NEW.parent_client_id AND p.tenant_id IS NOT DISTINCT FROM NEW.tenant_id AND p.country_id IS NOT DISTINCT FROM NEW.country_id AND p.parent_client_id IS NULL) THEN
  RAISE EXCEPTION 'Le compte de rattachement doit être un client principal du même pays';
 END IF;
 IF TG_OP='UPDATE' THEN
  IF EXISTS(SELECT 1 FROM clients s WHERE s.parent_client_id=NEW.id) THEN RAISE EXCEPTION 'Ce client possède déjà des sites : il ne peut pas devenir un site'; END IF;
  IF EXISTS(SELECT 1 FROM b2b_customer_orders o WHERE o.client_id=NEW.id AND o.is_global) THEN RAISE EXCEPTION 'Ce client porte un bon de commande global : il ne peut pas devenir un site'; END IF;
  IF EXISTS(SELECT 1 FROM b2b_terms x WHERE x.client_id=NEW.id) OR EXISTS(SELECT 1 FROM b2b_consumptions x WHERE x.client_id=NEW.id) OR EXISTS(SELECT 1 FROM b2b_invoices x WHERE x.client_id=NEW.id)
     OR EXISTS(SELECT 1 FROM b2b_exceptions x WHERE x.client_id=NEW.id) OR EXISTS(SELECT 1 FROM b2b_portal_users x WHERE x.client_id=NEW.id) OR EXISTS(SELECT 1 FROM fuel_card_accounts x WHERE x.client_id=NEW.id) THEN
   RAISE EXCEPTION 'Ce client a déjà son propre historique commercial (conditions, factures, cartes ou accès portail) : il ne peut pas devenir un site';
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.clients_site_guard() FROM PUBLIC,anon,authenticated;
-- Named to run after trg_set_tenant_country, which fills the scope on insert.
CREATE TRIGGER trg_z_clients_site_guard BEFORE INSERT OR UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION public.clients_site_guard();

CREATE OR REPLACE FUNCTION public.b2b_terms_account_only() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM clients c WHERE c.id=NEW.client_id AND c.parent_client_id IS NOT NULL) THEN RAISE EXCEPTION 'Les conditions B2B se définissent sur le compte client principal, pas sur un site'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.b2b_terms_account_only() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER b2b_terms_account_only BEFORE INSERT ON public.b2b_terms FOR EACH ROW EXECUTE FUNCTION public.b2b_terms_account_only();

CREATE OR REPLACE FUNCTION public.b2b_customer_order_action(_action text, _tenant uuid, _country uuid, _data jsonb)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE uid uuid:=auth.uid(); oid uuid; o b2b_customer_orders; l jsonb; cid uuid; pid uuid; qty numeric; why text; glob boolean;
BEGIN
 IF uid IS NULL OR NOT can_access_tenant_country(uid,_tenant,_country) THEN RAISE EXCEPTION 'Accès refusé'; END IF;
 IF NOT tenant_write_allowed(_tenant) OR NOT is_module_enabled(_tenant,_country,'commandes') THEN RAISE EXCEPTION 'Licence ou module indisponible'; END IF;
 IF NOT has_permission(uid,CASE WHEN _action='create' THEN 'orders.create' ELSE 'orders.edit' END) THEN RAISE EXCEPTION 'Droit commandes requis'; END IF;
 IF _action='create' THEN
  cid:=(_data->>'client_id')::uuid; glob:=coalesce(_data->>'scope','')='global';
  IF NOT EXISTS(SELECT 1 FROM clients WHERE id=cid AND tenant_id=_tenant AND country_id=_country AND is_active) THEN RAISE EXCEPTION 'Client hors périmètre ou inactif'; END IF;
  IF glob AND EXISTS(SELECT 1 FROM clients WHERE id=cid AND parent_client_id IS NOT NULL) THEN RAISE EXCEPTION 'Un BC global se rattache au compte client principal, pas à un site'; END IF;
  IF length(btrim(coalesce(_data->>'reference','')))=0 THEN RAISE EXCEPTION 'Référence BC obligatoire'; END IF;
  IF nullif(_data->>'order_date','') IS NULL OR (_data->>'order_date')::date>CURRENT_DATE THEN RAISE EXCEPTION 'Date BC invalide'; END IF;
  IF jsonb_typeof(_data->'lines') IS DISTINCT FROM 'array' OR jsonb_array_length(_data->'lines')=0 THEN RAISE EXCEPTION 'Au moins un produit'; END IF;
  INSERT INTO b2b_customer_orders(tenant_id,country_id,client_id,reference,order_date,notes,created_by,is_global)
  VALUES(_tenant,_country,cid,btrim(_data->>'reference'),(_data->>'order_date')::date,nullif(btrim(_data->>'notes'),''),uid,glob) RETURNING id INTO oid;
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
END $function$;

CREATE OR REPLACE FUNCTION public.customer_order_load_guard() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE ol b2b_customer_order_lines; o b2b_customer_orders; committed numeric;
BEGIN
 IF NEW.customer_order_line_id IS NULL THEN
  IF TG_OP='INSERT' AND NEW.destination_type='client' THEN RAISE EXCEPTION 'Sélectionnez le bon de commande du client'; END IF;
  IF TG_OP='UPDATE' AND OLD.customer_order_line_id IS NOT NULL THEN RAISE EXCEPTION 'Lien BC client non supprimable'; END IF;
  RETURN NEW;
 END IF;
 SELECT * INTO ol FROM b2b_customer_order_lines WHERE id=NEW.customer_order_line_id FOR UPDATE;
 SELECT * INTO o FROM b2b_customer_orders WHERE id=ol.customer_order_id;
 IF ol.id IS NULL OR o.status<>'active' OR o.tenant_id IS DISTINCT FROM NEW.tenant_id OR o.country_id IS DISTINCT FROM NEW.country_id OR ol.product_id IS DISTINCT FROM NEW.product_id OR NEW.destination_type<>'client' OR NEW.client_id IS NULL
    OR NOT (o.client_id=NEW.client_id OR (o.is_global AND EXISTS(SELECT 1 FROM clients s WHERE s.id=NEW.client_id AND s.parent_client_id=o.client_id)))
 THEN RAISE EXCEPTION 'BC client incompatible (client ou site, produit, pays ou statut)'; END IF;
 IF NOT is_module_enabled(NEW.tenant_id,NEW.country_id,'commandes') THEN RAISE EXCEPTION 'Module commandes indisponible'; END IF;
 IF TG_OP='UPDATE' AND OLD.customer_order_line_id IS DISTINCT FROM NEW.customer_order_line_id THEN RAISE EXCEPTION 'Lien BC client figé : annulez le BE non chargé'; END IF;
 SELECT coalesce(sum(CASE WHEN d.load_id IS NULL THEN l.qty_litres ELSE d.delivered END),0) INTO committed
 FROM logistics_trip_loads l JOIN logistics_trips t ON t.id=l.trip_id
 LEFT JOIN (SELECT load_id,sum(qty_delivered) delivered FROM logistics_load_deliveries GROUP BY load_id) d ON d.load_id=l.id
 WHERE l.customer_order_line_id=ol.id AND l.id<>NEW.id AND t.status<>'cancelled';
 IF NEW.qty_litres IS NULL OR NEW.qty_litres<=0 OR NEW.qty_litres::text IN ('NaN','Infinity','-Infinity') OR committed+NEW.qty_litres>ol.ordered_litres THEN RAISE EXCEPTION 'Volume BC disponible dépassé : % L disponibles',ol.ordered_litres-committed; END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.b2b_customer_order_overview(_tenant uuid, _country uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE uid uuid:=auth.uid(); result jsonb;
BEGIN
 IF uid IS NULL OR NOT can_access_tenant_country(uid,_tenant,_country) OR NOT is_module_enabled(_tenant,_country,'commandes') OR NOT (has_permission(uid,'orders.view') OR has_permission(uid,'lifting_orders.view') OR has_permission(uid,'b2b.view')) THEN RAISE EXCEPTION 'Accès commandes refusé'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.order_date DESC,x.reference,x.product_name),'[]'::jsonb) INTO result FROM (
  SELECT ol.id,ol.customer_order_id,o.reference,o.order_date,o.status,o.notes,o.client_id,c.name client_name,
   o.is_global,coalesce(c.parent_client_id,c.id) account_id,coalesce(pc.name,c.name) account_name,
   CASE WHEN o.is_global THEN (SELECT jsonb_agg(s.id) FROM clients s WHERE s.id=o.client_id OR s.parent_client_id=o.client_id) ELSE jsonb_build_array(o.client_id) END site_ids,
   ol.product_id,p.name product_name,ol.ordered_litres,
   coalesce(s.delivered,0) delivered_litres,coalesce(s.reserved,0) reserved_litres,
   ol.ordered_litres-coalesce(s.delivered,0) remaining_litres,
   ol.ordered_litres-coalesce(s.delivered,0)-coalesce(s.reserved,0) available_litres,
   coalesce(s.deliveries,'[]'::jsonb) deliveries
  FROM b2b_customer_order_lines ol JOIN b2b_customer_orders o ON o.id=ol.customer_order_id JOIN clients c ON c.id=o.client_id LEFT JOIN clients pc ON pc.id=c.parent_client_id JOIN petroleum_products p ON p.id=ol.product_id
  LEFT JOIN LATERAL (
   SELECT sum(coalesce(d.qty,0)) delivered,sum(CASE WHEN d.qty IS NULL THEN l.qty_litres ELSE 0 END) reserved,
     jsonb_agg(jsonb_build_object('load_id',l.id,'trip',t.reference,'site',lc.name,'planned_litres',l.qty_litres,'delivered_litres',d.qty,'delivered_at',d.dt,'invoice',d.invoice)) deliveries
   FROM logistics_trip_loads l JOIN logistics_trips t ON t.id=l.trip_id LEFT JOIN clients lc ON lc.id=l.client_id
   LEFT JOIN LATERAL (SELECT sum(dd.qty_delivered) qty,max(dd.delivered_at) dt,
       (SELECT max(i.number) FROM logistics_load_deliveries rd JOIN b2b_consumptions bc ON bc.delivery_id=rd.id JOIN b2b_invoice_lines il ON il.consumption_id=bc.id JOIN b2b_invoices i ON i.id=il.invoice_id WHERE rd.load_id=l.id AND i.tenant_id=_tenant AND i.country_id=_country) invoice
     FROM logistics_load_deliveries dd WHERE dd.load_id=l.id) d ON true
   WHERE l.customer_order_line_id=ol.id AND t.status<>'cancelled'
  ) s ON true WHERE o.tenant_id=_tenant AND o.country_id=_country
 ) x;
 RETURN result;
END $function$;

CREATE OR REPLACE FUNCTION public.b2b_site_delivery_after() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE cid uuid;
BEGIN
IF NOT public.is_module_enabled(NEW.tenant_id,NEW.country_id,'clients_b2b') OR NOT public.tenant_write_allowed(NEW.tenant_id) THEN RETURN NEW; END IF;
IF TG_TABLE_NAME='b2b_terms' THEN cid:=NEW.client_id; ELSE SELECT COALESCE(c.parent_client_id,c.id) INTO cid FROM public.logistics_trip_loads l JOIN public.clients c ON c.id=l.client_id WHERE l.id=NEW.load_id AND l.tenant_id=NEW.tenant_id AND l.country_id=NEW.country_id AND l.destination_type='client'; END IF;
IF cid IS NOT NULL THEN
BEGIN
PERFORM public.b2b_sync_site_deliveries(NEW.tenant_id,NEW.country_id,cid);
EXCEPTION WHEN OTHERS THEN
-- A commercial credit/pricing problem cannot undo a physical delivery or terms record.
-- Pending receptions remain visible; the invoice RPC retries and surfaces the actual error.
RAISE WARNING 'Livraison B2B en attente de valorisation : %', SQLERRM;
END;
END IF;
RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.b2b_sync_site_deliveries(_tenant uuid, _country uuid, _client uuid)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE terms public.b2b_terms%ROWTYPE; d record; price numeric; discount numeric; n integer := 0; parent uuid;
BEGIN
-- Site deliveries are valued on the main customer account (shared terms and credit).
SELECT parent_client_id INTO parent FROM public.clients WHERE id=_client AND tenant_id=_tenant AND country_id=_country;
IF parent IS NOT NULL THEN RETURN public.b2b_sync_site_deliveries(_tenant,_country,parent); END IF;
PERFORM 1 FROM public.clients WHERE id=_client AND tenant_id=_tenant AND country_id=_country AND is_active FOR UPDATE;
IF NOT FOUND THEN RETURN 0; END IF;
SELECT * INTO terms FROM public.b2b_terms WHERE client_id=_client AND tenant_id=_tenant AND country_id=_country ORDER BY effective_at DESC,created_at DESC LIMIT 1;
IF NOT FOUND THEN RETURN 0; END IF;
FOR d IN SELECT r.*, l.product_id, p.code, p.name FROM public.logistics_load_deliveries r JOIN public.logistics_trip_loads l ON l.id=r.load_id AND l.tenant_id=_tenant AND l.country_id=_country AND l.destination_type='client' AND (l.client_id=_client OR l.client_id IN (SELECT s.id FROM public.clients s WHERE s.parent_client_id=_client)) JOIN public.petroleum_products p ON p.id=l.product_id AND p.tenant_id=_tenant AND p.country_id=_country JOIN public.logistics_trips t ON t.id=r.trip_id AND t.tenant_id=_tenant AND t.country_id=_country AND t.status<>'cancelled' WHERE r.tenant_id=_tenant AND r.country_id=_country AND r.qty_delivered>0 AND r.delivered_at::date<=current_date AND NOT EXISTS(SELECT 1 FROM public.b2b_consumptions c WHERE c.delivery_id=r.id) ORDER BY r.delivered_at,r.id LOOP
price:=NULL;
SELECT CASE WHEN lower(d.code||' '||d.name) ~ '(gas|go\M|diesel)' THEN s.gasoil_price WHEN lower(d.code||' '||d.name) ~ '(super|sp\M|essence)' THEN s.super_price END INTO price FROM public.price_structures s WHERE s.tenant_id=_tenant AND s.country_id=_country AND s.is_active AND s.effective_date<=d.delivered_at::date ORDER BY s.effective_date DESC LIMIT 1;
IF price IS NULL OR price<=0 THEN CONTINUE; END IF;
discount:=COALESCE((terms.site_discounts->>d.product_id::text)::numeric,0);
IF discount<0 OR discount>=price THEN RAISE EXCEPTION 'Remise invalide : elle doit être comprise entre 0 et le prix officiel (exclu)'; END IF;
PERFORM public.b2b_check_credit(_tenant,_country,_client,round(d.qty_delivered*(public.b2b_site_net_price(price,discount)),2));
INSERT INTO public.b2b_consumptions(tenant_id,country_id,client_id,station_id,product_id,reference,consumed_on,litres,unit_price,actor_id,delivery_id,official_unit_price,discount_per_litre) VALUES(_tenant,_country,_client,NULL,d.product_id,'SITE-'||d.id::text,d.delivered_at::date,d.qty_delivered,public.b2b_site_net_price(price,discount),COALESCE(auth.uid(),d.author_id,terms.actor_id),d.id,price,discount);
n:=n+1;
END LOOP;
RETURN n;
END $function$;

CREATE OR REPLACE FUNCTION public.b2b_site_deliveries(_tenant uuid, _country uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
IF auth.uid() IS NULL OR NOT public.can_access_tenant_country(auth.uid(),_tenant,_country) OR NOT public.is_module_enabled(_tenant,_country,'clients_b2b') OR NOT (public.has_permission(auth.uid(),'b2b.view') OR public.has_permission(auth.uid(),'clients.view') OR public.is_platform_admin(auth.uid())) THEN RAISE EXCEPTION 'Accès B2B refusé'; END IF;
RETURN COALESCE((SELECT jsonb_agg(row_data ORDER BY delivered_at DESC) FROM (
SELECT d.id, COALESCE(c.parent_client_id,c.id) AS client_id, l.client_id AS site_id, l.product_id, d.qty_delivered AS litres, d.delivered_at, t.reference AS trip_reference, n.number AS bl_number, COALESCE(a.name,c.name) AS client_name, c.name AS site_name, p.name AS product_name, b.id AS consumption_id, b.unit_price, b.amount, COALESCE(b.official_unit_price,prices.price) AS official_unit_price, COALESCE(b.discount_per_litre,(terms.site_discounts->>l.product_id::text)::numeric,0) AS discount_per_litre, EXISTS(SELECT 1 FROM public.b2b_invoice_lines il WHERE il.consumption_id=b.id) AS billed
FROM public.logistics_load_deliveries d
JOIN public.logistics_trip_loads l ON l.id=d.load_id AND l.tenant_id=_tenant AND l.country_id=_country AND l.destination_type='client'
JOIN public.logistics_trips t ON t.id=d.trip_id AND t.tenant_id=_tenant AND t.country_id=_country AND t.status<>'cancelled'
JOIN public.clients c ON c.id=l.client_id AND c.tenant_id=_tenant AND c.country_id=_country
LEFT JOIN public.clients a ON a.id=c.parent_client_id
JOIN public.petroleum_products p ON p.id=l.product_id AND p.tenant_id=_tenant AND p.country_id=_country
LEFT JOIN public.logistics_delivery_notes n ON n.trip_id=t.id AND n.client_id=l.client_id AND n.tenant_id=_tenant AND n.country_id=_country
LEFT JOIN public.b2b_consumptions b ON b.delivery_id=d.id AND b.tenant_id=_tenant AND b.country_id=_country
LEFT JOIN LATERAL (SELECT s.site_discounts FROM public.b2b_terms s WHERE s.client_id=COALESCE(c.parent_client_id,c.id) AND s.tenant_id=_tenant AND s.country_id=_country ORDER BY s.effective_at DESC,s.created_at DESC LIMIT 1) terms ON true
LEFT JOIN LATERAL (SELECT CASE WHEN lower(p.code||' '||p.name) ~ '(gas|go\M|diesel)' THEN s.gasoil_price WHEN lower(p.code||' '||p.name) ~ '(super|sp\M|essence)' THEN s.super_price END AS price FROM public.price_structures s WHERE s.tenant_id=_tenant AND s.country_id=_country AND s.is_active AND s.effective_date<=d.delivered_at::date ORDER BY s.effective_date DESC LIMIT 1) prices ON true
WHERE d.tenant_id=_tenant AND d.country_id=_country
) row_data),'[]'::jsonb);
END $function$;

-- Invoicing a main account must also wait for its sites' unvalued deliveries.
DO $$
DECLARE src text; target text := 'l.client_id=cid AND l.destination_type=''client'' WHERE d.tenant_id';
BEGIN
 src := pg_get_functiondef('public.b2b_action(text,uuid,uuid,uuid,jsonb)'::regprocedure);
 IF position(target in src)=0 THEN RAISE EXCEPTION 'b2b_action: contrôle de facturation introuvable'; END IF;
 EXECUTE replace(src, target, '(l.client_id=cid OR l.client_id IN (SELECT s.id FROM public.clients s WHERE s.parent_client_id=cid)) AND l.destination_type=''client'' WHERE d.tenant_id');
END $$;