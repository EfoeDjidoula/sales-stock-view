-- Daily closures: the closed-year check follows the station's company AND country.
CREATE OR REPLACE FUNCTION public.closure_before()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE st record; bypass boolean := current_setting('app.closure_bypass', true) = 'on';
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Une clôture ne peut pas être supprimée';
  END IF;
  IF TG_OP = 'INSERT' THEN
    SELECT tenant_id, country_id INTO st FROM public.stations WHERE id = NEW.station_id;
    NEW.tenant_id := st.tenant_id; NEW.country_id := st.country_id;
    NEW.status := 'draft'; NEW.created_by := auth.uid();
    NEW.source := 'manual'; NEW.index_entry_id := NULL;
    NEW.total_volume := 0; NEW.total_amount := 0; NEW.total_collected := 0; NEW.cash_variance := 0;
    IF NEW.closure_date > current_date THEN
      RAISE EXCEPTION 'Impossible de clôturer une date future';
    END IF;
    IF EXISTS (SELECT 1 FROM public.fiscal_years WHERE tenant_id = NEW.tenant_id AND country_id = NEW.country_id AND year = extract(year FROM NEW.closure_date)::int AND status = 'closed') THEN
      RAISE EXCEPTION 'Exercice comptable % clôturé', extract(year FROM NEW.closure_date);
    END IF;
    RETURN NEW;
  END IF;
  IF bypass THEN NEW.updated_at := now(); RETURN NEW; END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Utilisez la procédure de soumission / validation / réouverture';
  END IF;
  IF OLD.status IN ('submitted','validated') THEN
    RAISE EXCEPTION 'Clôture verrouillée (statut %) : réouverture tracée obligatoire', OLD.status;
  END IF;
  IF (to_jsonb(NEW) - ARRAY['notes','updated_at']) IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['notes','updated_at']) THEN
    RAISE EXCEPTION 'Seules les notes peuvent être modifiées directement';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $function$;

-- Regression: closing one country never locks the daily closures of another country of the same company. Everything is rolled back.
DO $tests$
DECLARE s record; u uuid; y int := extract(year FROM current_date)::int; d1 date; d2 date; fa uuid; fb uuid;
BEGIN
  SELECT st.id, st.tenant_id, st.country_id AS b, tc.country_id AS a INTO s
    FROM public.stations st JOIN public.tenant_countries tc ON tc.tenant_id = st.tenant_id AND tc.country_id <> st.country_id
   WHERE public.tenant_write_allowed(st.tenant_id)
     AND NOT EXISTS (SELECT 1 FROM public.fiscal_years f WHERE f.tenant_id = st.tenant_id AND f.country_id = st.country_id AND f.year = y AND f.status = 'closed')
   ORDER BY st.id LIMIT 1;
  IF NOT FOUND THEN RAISE NOTICE 'SKIP: no company with two countries'; RETURN; END IF;
  SELECT pr.user_id INTO u FROM public.profiles pr WHERE pr.tenant_id = s.tenant_id LIMIT 1;
  IF u IS NULL THEN RAISE NOTICE 'SKIP: no user'; RETURN; END IF;
  SELECT max(x.g::date), min(x.g::date) INTO d1, d2 FROM (
    SELECT g FROM generate_series(current_date - 40, current_date, interval '1 day') g
     WHERE extract(year FROM g) = y AND NOT EXISTS (SELECT 1 FROM public.daily_closures c WHERE c.station_id = s.id AND c.closure_date = g::date)
     ORDER BY g DESC LIMIT 2) x;
  IF d1 IS NULL OR d1 = d2 THEN RAISE NOTICE 'SKIP: no free day'; RETURN; END IF;
  BEGIN
    PERFORM set_config('request.jwt.claim.sub', u::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
    -- Close the year of the other country only.
    SELECT f.id INTO fa FROM public.fiscal_years f WHERE f.tenant_id = s.tenant_id AND f.country_id = s.a AND f.year = y;
    IF fa IS NULL THEN
      INSERT INTO public.fiscal_years(year, status, created_by, tenant_id, country_id) VALUES (y, 'open', u, s.tenant_id, s.a) RETURNING id INTO fa;
    END IF;
    PERFORM set_config('lumatek.fiscal_action', fa::text, true);
    UPDATE public.fiscal_years SET status = 'closed', closed_at = now() WHERE id = fa;
    IF NOT EXISTS (SELECT 1 FROM public.fiscal_years f WHERE f.id = fa AND f.tenant_id = s.tenant_id AND f.country_id = s.a AND f.status = 'closed') THEN RAISE EXCEPTION 'Other country year not closed'; END IF;
    INSERT INTO public.daily_closures(station_id, closure_date) VALUES (s.id, d1);
    IF NOT EXISTS (SELECT 1 FROM public.daily_closures c WHERE c.station_id = s.id AND c.closure_date = d1 AND c.country_id = s.b) THEN RAISE EXCEPTION 'Closure of the open country not created'; END IF;
    -- The same company and country stays locked once its own year is closed.
    SELECT f.id INTO fb FROM public.fiscal_years f WHERE f.tenant_id = s.tenant_id AND f.country_id = s.b AND f.year = y;
    IF fb IS NULL THEN
      INSERT INTO public.fiscal_years(year, status, created_by, tenant_id, country_id) VALUES (y, 'open', u, s.tenant_id, s.b) RETURNING id INTO fb;
    END IF;
    PERFORM set_config('lumatek.fiscal_action', fb::text, true);
    UPDATE public.fiscal_years SET status = 'closed', closed_at = now() WHERE id = fb;
    BEGIN
      INSERT INTO public.daily_closures(station_id, closure_date) VALUES (s.id, d2);
      RAISE EXCEPTION 'Closure accepted in a closed year' USING ERRCODE = 'Z0002';
    EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%xercice comptable%clôturé%' THEN RAISE; END IF; END;
    RAISE EXCEPTION 'rollback' USING ERRCODE = 'Z0001';
  EXCEPTION WHEN SQLSTATE 'Z0001' THEN RAISE NOTICE 'PASS'; END;
END $tests$;