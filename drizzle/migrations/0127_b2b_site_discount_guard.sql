CREATE OR REPLACE FUNCTION public.b2b_site_net_price(_official numeric, _discount numeric) RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$ BEGIN IF _official IS NULL OR _official<=0 OR _discount IS NULL OR _discount<0 OR _discount>=_official OR _official::text IN ('NaN','Infinity','-Infinity') OR _discount::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Prix officiel ou remise invalide'; END IF; RETURN _official-_discount; END $$;
REVOKE ALL ON FUNCTION public.b2b_site_net_price(numeric,numeric) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.b2b_site_net_price(numeric,numeric) TO service_role;
CREATE OR REPLACE FUNCTION public.b2b_site_discount_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE item record; price numeric; BEGIN FOR item IN SELECT p.code,p.name,(x.value#>>'{}')::numeric AS discount FROM jsonb_each(NEW.site_discounts) x JOIN public.petroleum_products p ON p.id=x.key::uuid AND p.tenant_id=NEW.tenant_id AND p.country_id=NEW.country_id LOOP
SELECT CASE WHEN lower(item.code||' '||item.name) ~ '(gas|go\M|diesel)' THEN s.gasoil_price WHEN lower(item.code||' '||item.name) ~ '(super|sp\M|essence)' THEN s.super_price END INTO price FROM public.price_structures s WHERE s.tenant_id=NEW.tenant_id AND s.country_id=NEW.country_id AND s.is_active AND s.effective_date<=current_date ORDER BY s.effective_date DESC LIMIT 1;
IF item.discount IS NULL OR item.discount<0 OR item.discount::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Remise invalide'; END IF;
IF price IS NOT NULL AND price>0 THEN PERFORM public.b2b_site_net_price(price,item.discount); END IF;
END LOOP; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.b2b_site_discount_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER b2b_site_discount_check BEFORE INSERT ON public.b2b_terms FOR EACH ROW EXECUTE FUNCTION public.b2b_site_discount_guard();
DO $$ DECLARE definition text; BEGIN SELECT pg_get_functiondef('public.b2b_sync_site_deliveries(uuid,uuid,uuid)'::regprocedure) INTO definition; definition:=replace(definition,'price-discount','public.b2b_site_net_price(price,discount)'); EXECUTE definition; END $$;
DO $$ BEGIN
IF public.b2b_site_net_price(765,10)*5000<>3775000 THEN RAISE EXCEPTION 'Official price minus discount regression'; END IF;
IF public.b2b_site_net_price(765,0)*5000<>3825000 THEN RAISE EXCEPTION 'Zero discount regression'; END IF;
BEGIN PERFORM public.b2b_site_net_price(765,-1); RAISE EXCEPTION 'Negative discount accepted' USING ERRCODE='XX000'; EXCEPTION WHEN raise_exception THEN NULL; END;
BEGIN PERFORM public.b2b_site_net_price(765,765); RAISE EXCEPTION 'Excessive discount accepted' USING ERRCODE='XX000'; EXCEPTION WHEN raise_exception THEN NULL; END;
END $$;