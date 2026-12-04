CREATE OR REPLACE FUNCTION public.b2b_sync_site_deliveries(_tenant uuid, _country uuid, _client uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE terms public.b2b_terms%ROWTYPE; d record; price numeric; n integer := 0;
BEGIN
PERFORM 1 FROM public.clients WHERE id=_client AND tenant_id=_tenant AND country_id=_country AND is_active FOR UPDATE;
IF NOT FOUND THEN RETURN 0; END IF;
SELECT * INTO terms FROM public.b2b_terms WHERE client_id=_client AND tenant_id=_tenant AND country_id=_country ORDER BY effective_at DESC,created_at DESC LIMIT 1;
IF NOT FOUND THEN RETURN 0; END IF;
FOR d IN SELECT r.*, l.product_id FROM public.logistics_load_deliveries r JOIN public.logistics_trip_loads l ON l.id=r.load_id AND l.tenant_id=_tenant AND l.country_id=_country AND l.destination_type='client' AND l.client_id=_client JOIN public.logistics_trips t ON t.id=r.trip_id AND t.tenant_id=_tenant AND t.country_id=_country AND t.status<>'cancelled' WHERE r.tenant_id=_tenant AND r.country_id=_country AND r.qty_delivered>0 AND r.delivered_at::date<=current_date AND NOT EXISTS(SELECT 1 FROM public.b2b_consumptions c WHERE c.delivery_id=r.id) ORDER BY r.delivered_at,r.id LOOP
price := NULLIF(terms.negotiated_prices->>d.product_id::text,'')::numeric;
IF price IS NULL OR price<=0 THEN CONTINUE; END IF;
PERFORM public.b2b_check_credit(_tenant,_country,_client,round(d.qty_delivered*price,2));
INSERT INTO public.b2b_consumptions(tenant_id,country_id,client_id,station_id,product_id,reference,consumed_on,litres,unit_price,actor_id,delivery_id) VALUES(_tenant,_country,_client,NULL,d.product_id,'SITE-'||d.id::text,d.delivered_at::date,d.qty_delivered,price,COALESCE(auth.uid(),d.author_id,terms.actor_id),d.id);
n:=n+1;
END LOOP;
RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.b2b_sync_site_deliveries(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.b2b_sync_site_deliveries(uuid,uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.b2b_site_delivery_after() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE cid uuid;
BEGIN
IF NOT public.is_module_enabled(NEW.tenant_id,NEW.country_id,'clients_b2b') OR NOT public.tenant_write_allowed(NEW.tenant_id) THEN RETURN NEW; END IF;
IF TG_TABLE_NAME='b2b_terms' THEN cid:=NEW.client_id; ELSE SELECT client_id INTO cid FROM public.logistics_trip_loads WHERE id=NEW.load_id AND tenant_id=NEW.tenant_id AND country_id=NEW.country_id AND destination_type='client'; END IF;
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
END $$;
REVOKE ALL ON FUNCTION public.b2b_site_delivery_after() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER b2b_sync_delivery AFTER INSERT ON public.logistics_load_deliveries FOR EACH ROW EXECUTE FUNCTION public.b2b_site_delivery_after();
CREATE TRIGGER b2b_sync_terms AFTER INSERT ON public.b2b_terms FOR EACH ROW EXECUTE FUNCTION public.b2b_site_delivery_after();
DO $$ DECLARE definition text; needle text := 'ELSIF _action=''invoice'' THEN'; BEGIN
SELECT pg_get_functiondef('public.b2b_action(text,uuid,uuid,uuid,jsonb)'::regprocedure) INTO definition;
IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Invoice branch not found'; END IF;
definition:=replace(definition,needle,needle||' PERFORM public.b2b_sync_site_deliveries(_tenant,_country,cid); IF EXISTS(SELECT 1 FROM public.logistics_load_deliveries d JOIN public.logistics_trip_loads l ON l.id=d.load_id AND l.tenant_id=_tenant AND l.country_id=_country AND l.client_id=cid AND l.destination_type=''client'' WHERE d.tenant_id=_tenant AND d.country_id=_country AND d.qty_delivered>0 AND d.delivered_at::date BETWEEN (_data->>''period_start'')::date AND (_data->>''period_end'')::date AND NOT EXISTS(SELECT 1 FROM public.b2b_consumptions c WHERE c.delivery_id=d.id)) THEN RAISE EXCEPTION ''Configurez les tarifs négociés des livraisons sur site avant de facturer cette période''; END IF;');
EXECUTE definition;
END $$;