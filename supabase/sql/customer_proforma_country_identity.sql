CREATE OR REPLACE FUNCTION public.customer_proforma_action(_action text,_tenant uuid,_country uuid,_data jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); pf b2b_customer_proformas; cid uuid; c clients; ps price_structures; pid uuid; prod petroleum_products; item jsonb; lines jsonb:='[]'; qty numeric; base numeric; vat numeric; price numeric; product_code text; num text; oid uuid; why text; company text;
BEGIN
 IF uid IS NULL OR NOT can_access_tenant_country(uid,_tenant,_country) OR NOT tenant_write_allowed(_tenant) OR NOT is_module_enabled(_tenant,_country,'commandes') OR NOT is_module_enabled(_tenant,_country,'proforma') THEN RAISE EXCEPTION 'Accès proforma refusé'; END IF;
 IF NOT has_permission(uid,CASE WHEN _action IN ('create','issue') THEN 'proforma.create' ELSE 'proforma.edit' END) THEN RAISE EXCEPTION 'Droit proforma requis'; END IF;
 IF _action='create' THEN
  SELECT * INTO c FROM clients WHERE id=(_data->>'client_id')::uuid AND tenant_id=_tenant AND country_id=_country AND is_active;
  IF NOT FOUND THEN RAISE EXCEPTION 'Client créé et actif requis dans ce pays'; END IF;
  IF nullif(_data->>'issue_date','') IS NULL OR (_data->>'issue_date')::date>CURRENT_DATE OR nullif(_data->>'valid_until','') IS NULL OR (_data->>'valid_until')::date<(_data->>'issue_date')::date THEN RAISE EXCEPTION 'Dates proforma invalides'; END IF;
  SELECT * INTO ps FROM price_structures WHERE tenant_id=_tenant AND country_id=_country AND is_active AND effective_date<=(_data->>'issue_date')::date ORDER BY effective_date DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Aucune structure officielle active à cette date'; END IF;
  IF jsonb_typeof(_data->'lines') IS DISTINCT FROM 'array' OR jsonb_array_length(_data->'lines') NOT BETWEEN 1 AND 2 THEN RAISE EXCEPTION 'Un ou deux produits requis'; END IF;
  FOR item IN SELECT * FROM jsonb_array_elements(_data->'lines') LOOP
   qty:=(item->>'quantity')::numeric; product_code:=item->>'product';
   IF qty IS NULL OR qty<=0 OR qty::text IN ('NaN','Infinity','-Infinity') OR product_code NOT IN ('super','gasoil') OR product_code IS NULL THEN RAISE EXCEPTION 'Produit et volume positif requis'; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(lines) l WHERE l->>'product'=product_code) THEN RAISE EXCEPTION 'Produit en double'; END IF;
   SELECT * INTO prod FROM petroleum_products p WHERE tenant_id=_tenant AND country_id=_country AND status='active' AND lower(p.code) IN (CASE WHEN product_code='super' THEN 'super' ELSE 'gasoil' END,CASE WHEN product_code='super' THEN 'unlead' ELSE 'ago' END) ORDER BY id LIMIT 1;
   -- Product variable is qualified below to avoid ambiguity with the record field.
   IF prod.id IS NULL THEN RAISE EXCEPTION 'Produit actif introuvable'; END IF;
   price:=CASE product_code WHEN 'super' THEN ps.super_price ELSE ps.gasoil_price END;
   IF price IS NULL OR price<=0 THEN RAISE EXCEPTION 'Prix officiel manquant'; END IF;
   base:=coalesce(customer_proforma_tax(ps.elements,product_code,ARRAY['TOTAL HORS TAXES','ASSIETTE']),customer_proforma_tax(ps.elements,product_code,ARRAY['TOTAL HORS TAXES']),0);
   vat:=coalesce(customer_proforma_tax(ps.elements,product_code,ARRAY['TVA','PRIX CESSION POMPE']),customer_proforma_tax(ps.elements,product_code,ARRAY['TVA','CESSION']),0);
   lines:=lines||jsonb_build_array(jsonb_build_object('product',product_code,'product_id',prod.id,'productLabel',prod.name,'quantity',qty,'breakdown',jsonb_build_object('ttc',price,'baseTaxable',base,'tva',vat,'baseExoneree',greatest(0,round(price-base-vat,3)),'tvaRate',CASE WHEN base>0 THEN round(vat/base,2) ELSE 0 END)));
  END LOOP;
  PERFORM pg_advisory_xact_lock(hashtextextended(_tenant::text||_country::text||'proformas',0));
  SELECT 'PRO-'||extract(year from (_data->>'issue_date')::date)::text||'-'||lpad((count(*)+1)::text,6,'0') INTO num FROM b2b_customer_proformas WHERE tenant_id=_tenant AND country_id=_country;
  SELECT coalesce(nullif(tc.legal_name,''),nullif(t.legal_name,''),t.name) INTO company FROM tenants t LEFT JOIN tenant_countries tc ON tc.tenant_id=t.id AND tc.country_id=_country WHERE t.id=_tenant;
  INSERT INTO b2b_customer_proformas(tenant_id,country_id,client_id,number,issue_date,valid_until,created_by,snapshot)
   VALUES(_tenant,_country,c.id,num,(_data->>'issue_date')::date,(_data->>'valid_until')::date,uid,jsonb_build_object('lines',lines,'client',jsonb_build_object('name',c.name,'address',c.address,'phone',c.phone,'taxId',c.tax_id),'company',company,'structureLabel',ps.label,'structure_id',ps.id,'countryName',(select name from countries where id=_country))) RETURNING * INTO pf;
 ELSE
  SELECT * INTO pf FROM b2b_customer_proformas WHERE id=(_data->>'id')::uuid AND tenant_id=_tenant AND country_id=_country FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Proforma introuvable'; END IF;
  IF _action='issue' THEN
   IF pf.status<>'draft' THEN RAISE EXCEPTION 'Proforma déjà émise'; END IF;
   IF pf.valid_until<CURRENT_DATE THEN RAISE EXCEPTION 'Proforma expirée'; END IF;
   IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='customer-proformas' AND name=_tenant::text||'/'||_country::text||'/'||pf.id::text||'/document.pdf') THEN RAISE EXCEPTION 'PDF conservé requis avant émission'; END IF;
   UPDATE b2b_customer_proformas SET status='issued',pdf_path=_tenant::text||'/'||_country::text||'/'||pf.id::text||'/document.pdf' WHERE id=pf.id;
  ELSIF _action='accept' THEN
   IF pf.status<>'issued' OR pf.valid_until<CURRENT_DATE THEN RAISE EXCEPTION 'Proforma non émise ou expirée'; END IF;
   UPDATE b2b_customer_proformas SET status='accepted' WHERE id=pf.id;
  ELSIF _action='cancel' THEN
   why:=btrim(coalesce(_data->>'reason','')); IF length(why)<5 OR pf.status NOT IN ('draft','issued','accepted') OR pf.customer_order_id IS NOT NULL THEN RAISE EXCEPTION 'Annulation interdite ou motif manquant'; END IF;
   UPDATE b2b_customer_proformas SET status='cancelled' WHERE id=pf.id;
  ELSIF _action='convert' THEN
   IF pf.status<>'accepted' OR pf.customer_order_id IS NOT NULL OR pf.valid_until<CURRENT_DATE THEN RAISE EXCEPTION 'Proforma non acceptée, expirée ou déjà convertie'; END IF;
   SELECT jsonb_agg(jsonb_build_object('product_id',l->>'product_id','ordered_litres',l->'quantity')) INTO lines FROM jsonb_array_elements(pf.snapshot->'lines') l;
   oid:=b2b_customer_order_action('create',_tenant,_country,jsonb_build_object('client_id',pf.client_id,'reference',_data->>'reference','order_date',_data->>'order_date','notes','Proforma '||pf.number,'lines',lines));
   UPDATE b2b_customer_proformas SET customer_order_id=oid,status='converted' WHERE id=pf.id;
  ELSE RAISE EXCEPTION 'Action proforma inconnue'; END IF;
 END IF;
 INSERT INTO b2b_customer_proforma_events(proforma_id,tenant_id,country_id,action,reason,actor_id) VALUES(pf.id,_tenant,_country,_action,why,uid);
 RETURN pf.id;
END $$;
