-- Privileged, transactional regression checks. No business rows are kept.
DO $tests$
DECLARE te uuid; co uuid; pr uuid; u uuid; a uuid; s1 uuid; s2 uuid; x uuid; g uuid; gl uuid; sp uuid; spl uuid; tr uuid;
BEGIN
 BEGIN
  SELECT o.tenant_id,o.country_id,l.product_id,c.user_id INTO te,co,pr,u FROM public.b2b_customer_orders o JOIN public.b2b_customer_order_lines l ON l.customer_order_id=o.id JOIN public.clients c ON c.id=o.client_id ORDER BY o.created_at,l.id LIMIT 1;
  IF te IS NULL THEN RAISE EXCEPTION 'No regression scope'; END IF;
  INSERT INTO public.clients(user_id,name,tenant_id,country_id) VALUES(u,'ZZ-REG compte',te,co) RETURNING id INTO a;
  INSERT INTO public.clients(user_id,name,tenant_id,country_id,parent_client_id) VALUES(u,'ZZ-REG site 1',te,co,a) RETURNING id INTO s1;
  INSERT INTO public.clients(user_id,name,tenant_id,country_id,parent_client_id) VALUES(u,'ZZ-REG site 2',te,co,a) RETURNING id INTO s2;
  INSERT INTO public.clients(user_id,name,tenant_id,country_id) VALUES(u,'ZZ-REG autre',te,co) RETURNING id INTO x;
  BEGIN
   INSERT INTO public.clients(user_id,name,tenant_id,country_id,parent_client_id) VALUES(u,'ZZ-REG sous-site',te,co,s1);
   RAISE EXCEPTION 'Nested site accepted' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Le compte de rattachement%' THEN RAISE; END IF; END;
  BEGIN
   UPDATE public.clients SET parent_client_id=x WHERE id=a;
   RAISE EXCEPTION 'Account with sites became a site' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Ce client possède déjà des sites%' THEN RAISE; END IF; END;
  INSERT INTO public.b2b_customer_orders(tenant_id,country_id,client_id,reference,order_date,is_global) VALUES(te,co,a,'ZZ-REG-GLOBAL',current_date,true) RETURNING id INTO g;
  INSERT INTO public.b2b_customer_order_lines(customer_order_id,tenant_id,country_id,product_id,ordered_litres) VALUES(g,te,co,pr,10000) RETURNING id INTO gl;
  INSERT INTO public.b2b_customer_orders(tenant_id,country_id,client_id,reference,order_date) VALUES(te,co,s1,'ZZ-REG-SITE',current_date) RETURNING id INTO sp;
  INSERT INTO public.b2b_customer_order_lines(customer_order_id,tenant_id,country_id,product_id,ordered_litres) VALUES(sp,te,co,pr,5000) RETURNING id INTO spl;
  INSERT INTO public.logistics_trips(tenant_id,country_id) VALUES(te,co) RETURNING id INTO tr;
  -- One global order debited by two sites of the account.
  INSERT INTO public.logistics_trip_loads(tenant_id,country_id,trip_id,product_id,qty_litres,destination_type,client_id,stop_order,customer_order_line_id) VALUES(te,co,tr,pr,6000,'client',s1,1,gl);
  INSERT INTO public.logistics_trip_loads(tenant_id,country_id,trip_id,product_id,qty_litres,destination_type,client_id,stop_order,customer_order_line_id) VALUES(te,co,tr,pr,4000,'client',s2,2,gl);
  BEGIN
   INSERT INTO public.logistics_trip_loads(tenant_id,country_id,trip_id,product_id,qty_litres,destination_type,client_id,stop_order,customer_order_line_id) VALUES(te,co,tr,pr,1,'client',s2,3,gl);
   RAISE EXCEPTION 'Global order overdrawn across sites' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Volume BC disponible dépassé%' THEN RAISE; END IF; END;
  BEGIN
   INSERT INTO public.logistics_trip_loads(tenant_id,country_id,trip_id,product_id,qty_litres,destination_type,client_id,stop_order,customer_order_line_id) VALUES(te,co,tr,pr,1,'client',x,3,gl);
   RAISE EXCEPTION 'Global order used by another customer' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'BC client incompatible%' THEN RAISE; END IF; END;
  -- A site-specific order serves its own site only.
  INSERT INTO public.logistics_trip_loads(tenant_id,country_id,trip_id,product_id,qty_litres,destination_type,client_id,stop_order,customer_order_line_id) VALUES(te,co,tr,pr,2000,'client',s1,4,spl);
  BEGIN
   INSERT INTO public.logistics_trip_loads(tenant_id,country_id,trip_id,product_id,qty_litres,destination_type,client_id,stop_order,customer_order_line_id) VALUES(te,co,tr,pr,1000,'client',s2,5,spl);
   RAISE EXCEPTION 'Site order used by another site' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'BC client incompatible%' THEN RAISE; END IF; END;
  BEGIN
   INSERT INTO public.logistics_trip_loads(tenant_id,country_id,trip_id,product_id,qty_litres,destination_type,client_id,stop_order,customer_order_line_id) VALUES(te,co,tr,pr,1000,'client',a,5,spl);
   RAISE EXCEPTION 'Site order used by the main account' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'BC client incompatible%' THEN RAISE; END IF; END;
  BEGIN
   UPDATE public.clients SET parent_client_id=NULL WHERE id=s1;
   RAISE EXCEPTION 'Site with global loads detached' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Ce site a déjà des chargements%' THEN RAISE; END IF; END;
  BEGIN
   INSERT INTO public.b2b_terms(tenant_id,country_id,client_id) VALUES(te,co,s1);
   RAISE EXCEPTION 'Terms accepted on a site' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Les conditions B2B se définissent sur le compte client principal%' THEN RAISE; END IF; END;
  IF (SELECT sum(qty_litres) FROM public.logistics_trip_loads WHERE customer_order_line_id=gl)<>10000 THEN RAISE EXCEPTION 'Global order debit mismatch'; END IF;
  RAISE EXCEPTION 'regression_passed' USING ERRCODE='Z0001';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN
  RAISE NOTICE 'PASS: site hierarchy, global order across sites, overdraw, foreign customer, site-specific order, detach lock, account-only terms';
 END;
END $tests$;