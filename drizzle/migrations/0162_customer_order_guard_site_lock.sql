DO $$
DECLARE src text; target text := ' IF ol.id IS NULL OR o.status<>''active''';
BEGIN
 src := pg_get_functiondef('public.customer_order_load_guard()'::regprocedure);
 IF position(target in src)=0 THEN RAISE EXCEPTION 'customer_order_load_guard: point d''insertion introuvable'; END IF;
 -- Wait for a concurrent detach of the site before reading its account.
 EXECUTE replace(src, target, ' IF o.is_global AND o.client_id IS DISTINCT FROM NEW.client_id THEN PERFORM 1 FROM clients WHERE id=NEW.client_id FOR SHARE; END IF;' || E'\n' || target);
 IF position('FOR SHARE' in pg_get_functiondef('public.customer_order_load_guard()'::regprocedure))=0 THEN RAISE EXCEPTION 'customer_order_load_guard: verrou non posé'; END IF;
END $$;