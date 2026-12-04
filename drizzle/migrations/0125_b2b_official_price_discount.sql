ALTER TABLE public.b2b_terms ADD COLUMN site_discounts jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(site_discounts)='object');
ALTER TABLE public.b2b_consumptions ADD COLUMN official_unit_price numeric, ADD COLUMN discount_per_litre numeric NOT NULL DEFAULT 0 CHECK(discount_per_litre>=0);
ALTER TABLE public.b2b_consumptions ADD CONSTRAINT b2b_site_price_consistent CHECK(delivery_id IS NULL OR (official_unit_price IS NOT NULL AND official_unit_price>0 AND discount_per_litre<official_unit_price AND unit_price=official_unit_price-discount_per_litre));
CREATE OR REPLACE FUNCTION public.b2b_sync_site_deliveries(_tenant uuid, _country uuid, _client uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE terms public.b2b_terms%ROWTYPE; d record; price numeric; discount numeric; n integer := 0;
BEGIN
PERFORM 1 FROM public.clients WHERE id=_client AND tenant_id=_tenant AND country_id=_country AND is_active FOR UPDATE;
IF NOT FOUND THEN RETURN 0; END IF;
SELECT * INTO terms FROM public.b2b_terms WHERE client_id=_client AND tenant_id=_tenant AND country_id=_country ORDER BY effective_at DESC,created_at DESC LIMIT 1;
IF NOT FOUND THEN RETURN 0; END IF;
FOR d IN SELECT r.*, l.product_id, p.code, p.name FROM public.logistics_load_deliveries r JOIN public.logistics_trip_loads l ON l.id=r.load_id AND l.tenant_id=_tenant AND l.country_id=_country AND l.destination_type='client' AND l.client_id=_client JOIN public.petroleum_products p ON p.id=l.product_id AND p.tenant_id=_tenant AND p.country_id=_country JOIN public.logistics_trips t ON t.id=r.trip_id AND t.tenant_id=_tenant AND t.country_id=_country AND t.status<>'cancelled' WHERE r.tenant_id=_tenant AND r.country_id=_country AND r.qty_delivered>0 AND r.delivered_at::date<=current_date AND NOT EXISTS(SELECT 1 FROM public.b2b_consumptions c WHERE c.delivery_id=r.id) ORDER BY r.delivered_at,r.id LOOP
price:=NULL;
SELECT CASE WHEN lower(d.code||' '||d.name) ~ '(gas|go\M|diesel)' THEN s.gasoil_price WHEN lower(d.code||' '||d.name) ~ '(super|sp\M|essence)' THEN s.super_price END INTO price FROM public.price_structures s WHERE s.tenant_id=_tenant AND s.country_id=_country AND s.is_active AND s.effective_date<=d.delivered_at::date ORDER BY s.effective_date DESC LIMIT 1;
IF price IS NULL OR price<=0 THEN CONTINUE; END IF;
discount:=COALESCE((terms.site_discounts->>d.product_id::text)::numeric,0);
IF discount<0 OR discount>=price THEN RAISE EXCEPTION 'Remise invalide : elle doit être comprise entre 0 et le prix officiel (exclu)'; END IF;
PERFORM public.b2b_check_credit(_tenant,_country,_client,round(d.qty_delivered*(price-discount),2));
INSERT INTO public.b2b_consumptions(tenant_id,country_id,client_id,station_id,product_id,reference,consumed_on,litres,unit_price,actor_id,delivery_id,official_unit_price,discount_per_litre) VALUES(_tenant,_country,_client,NULL,d.product_id,'SITE-'||d.id::text,d.delivered_at::date,d.qty_delivered,price-discount,COALESCE(auth.uid(),d.author_id,terms.actor_id),d.id,price,discount);
n:=n+1;
END LOOP;
RETURN n;
END $$;
DO $$ DECLARE definition text; BEGIN
SELECT pg_get_functiondef('public.b2b_action(text,uuid,uuid,uuid,jsonb)'::regprocedure) INTO definition;
IF strpos(definition,'IF _action=''terms'' THEN')=0 OR strpos(definition,'site_ids,actor_id,reason) VALUES')=0 THEN RAISE EXCEPTION 'Terms branch not found'; END IF;
definition:=replace(definition,'IF _action=''terms'' THEN','IF _action=''terms'' THEN IF jsonb_typeof(COALESCE(_data->''site_discounts'',''{}''::jsonb))<>''object'' THEN RAISE EXCEPTION ''Remises invalides''; END IF; FOR price_key IN SELECT jsonb_object_keys(COALESCE(_data->''site_discounts'',''{}''::jsonb)) LOOP IF NOT EXISTS(SELECT 1 FROM public.petroleum_products WHERE id=price_key::uuid AND tenant_id=_tenant AND country_id=_country) OR (_data->''site_discounts''->>price_key)::numeric IS NULL OR (_data->''site_discounts''->>price_key)::numeric<0 THEN RAISE EXCEPTION ''Produit ou remise invalide''; END IF; END LOOP;');
definition:=replace(definition,'site_ids,actor_id,reason) VALUES','site_ids,actor_id,reason,site_discounts) VALUES');
definition:=replace(definition,'auth.uid(),_data->>''reason'') RETURNING id INTO result_id; ELSIF _action=''exception''','auth.uid(),_data->>''reason'',COALESCE(_data->''site_discounts'',''{}''::jsonb)) RETURNING id INTO result_id; ELSIF _action=''exception''');
definition:=replace(definition,'Configurez les tarifs négociés des livraisons sur site avant de facturer cette période','Conditions de crédit ou structure officielle de prix manquantes pour les livraisons sur site de cette période');
EXECUTE definition;
END $$;