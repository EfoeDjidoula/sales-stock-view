DO $$ DECLARE result jsonb; test_invoice uuid; total numeric; linked integer; uid uuid:='76bd6bfe-b005-41eb-bbc0-6a53e28ac757'; tenant uuid:='c58205dd-0099-4c98-afaf-2f15b9a4aeff'; country uuid:='75ff68df-5d76-4d04-8ab8-ffaf28a05daa'; client uuid:='914ea34d-3ffc-47ea-b978-7946d079917c'; BEGIN
BEGIN
PERFORM set_config('request.jwt.claim.sub',uid::text,true);
PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',uid,'role','authenticated')::text,true);
result:=public.b2b_action('terms',tenant,country,client,jsonb_build_object('contract_reference','ROLLBACK-TEST','reason','Verification rollback only','credit_limit',100000000,'payment_days',30,'policy','auto_block','alert_levels',jsonb_build_array(70,80,90,100),'negotiated_prices','{}'::jsonb,'site_ids','[]'::jsonb,'site_discounts',jsonb_build_object('f2fc341b-fe40-4c7a-abba-e9ad45cf435b',10)));
SELECT count(*),sum(amount) INTO linked,total FROM public.b2b_consumptions WHERE client_id=client AND delivery_id IS NOT NULL;
IF linked<>4 OR total<>11325000 THEN RAISE EXCEPTION 'Site sync failed: %, %',linked,total; END IF;
result:=public.b2b_action('invoice',tenant,country,client,jsonb_build_object('period_start','2026-11-30','period_end','2026-11-30'));
test_invoice:=(result->>'id')::uuid;
SELECT amount INTO total FROM public.b2b_invoices WHERE id=test_invoice;
IF total<>11325000 OR (SELECT count(*) FROM public.b2b_invoice_lines WHERE invoice_id=test_invoice)<>4 THEN RAISE EXCEPTION 'Invoice amount or lines failed'; END IF;
BEGIN
PERFORM public.b2b_action('invoice',tenant,country,client,jsonb_build_object('period_start','2026-11-30','period_end','2026-11-30'));
RAISE EXCEPTION 'Duplicate invoice accepted' USING ERRCODE='XX000';
EXCEPTION WHEN raise_exception THEN NULL;
END;
RAISE EXCEPTION 'ROLLBACK_VERIFIED_B2B' USING ERRCODE='ZX001';
EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'Validated: 4 receptions, 15000 L, official 765 less 10 FCFA/L, invoice 11325000 FCFA, no duplicate; all test writes rolled back'; END;
END $$;