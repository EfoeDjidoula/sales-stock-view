-- Privileged, transactional regression checks. No business rows are changed.
DO $tests$
DECLARE u uuid; te uuid; co uuid; station uuid; outside_station uuid;
  ps numeric; pg numeric; result jsonb; iso text;
BEGIN
  BEGIN
    SELECT p.user_id, s.tenant_id, s.country_id, s.id INTO u, te, co, station
      FROM public.profiles p JOIN public.station_assignments a ON a.user_id = p.user_id
      JOIN public.stations s ON s.id = a.station_id
      WHERE NOT EXISTS (SELECT 1 FROM public.platform_admins x WHERE x.user_id = p.user_id)
      ORDER BY p.user_id, s.id LIMIT 1;
    IF u IS NULL THEN RAISE EXCEPTION 'No station-scoped regression account'; END IF;
    PERFORM set_config('request.jwt.claim.sub', u::text, true);
    IF public.has_permission(u, 'price_structures.edit') THEN RAISE EXCEPTION 'Regression account must not edit prices'; END IF;
    SELECT super_price, gasoil_price INTO ps, pg FROM public.price_structures
      WHERE tenant_id = te AND country_id = co AND is_active AND effective_date <= CURRENT_DATE
      ORDER BY effective_date DESC LIMIT 1;
    SELECT iso_code INTO iso FROM public.countries WHERE id = co;
    IF iso = 'BJ' THEN ps := CASE WHEN COALESCE(ps,0)>0 THEN ps ELSE 695 END; pg := CASE WHEN COALESCE(pg,0)>0 THEN pg ELSE 720 END; END IF;
    IF COALESCE(ps,0)<=0 OR COALESCE(pg,0)<=0 THEN RAISE EXCEPTION 'No official regression prices'; END IF;
    result := public.account_closing_prices(te, co, CURRENT_DATE, ps, pg);
    IF (result->>'super')::numeric IS DISTINCT FROM ps OR (result->>'gasoil')::numeric IS DISTINCT FROM pg THEN RAISE EXCEPTION 'Official prices not preserved'; END IF;
    BEGIN
      PERFORM public.account_closing_prices(te, co, CURRENT_DATE, ps + 1, pg);
      RAISE EXCEPTION 'Forged price accepted' USING ERRCODE = 'Z0002';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM NOT LIKE 'Les prix de valorisation doivent correspondre%' THEN RAISE; END IF;
    END;
    BEGIN
      PERFORM public.account_closing_prices(te, gen_random_uuid(), CURRENT_DATE, ps, pg);
      RAISE EXCEPTION 'Missing country price accepted' USING ERRCODE = 'Z0002';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM NOT LIKE 'Aucune structure de prix applicable%' THEN RAISE; END IF;
    END;
    SELECT id INTO outside_station FROM public.stations s
      WHERE s.tenant_id = te AND s.country_id = co
        AND NOT EXISTS (SELECT 1 FROM public.station_assignments a WHERE a.user_id = u AND a.station_id = s.id)
      ORDER BY s.id LIMIT 1;
    IF outside_station IS NULL THEN RAISE EXCEPTION 'No outside-scope regression station'; END IF;
    IF NOT public.station_in_my_scope(station) OR public.station_in_my_scope(outside_station) THEN RAISE EXCEPTION 'Station revocation predicate failed'; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='index_tank_readings'
      AND cmd='SELECT' AND permissive='RESTRICTIVE' AND qual='station_in_my_scope(station_id)') THEN RAISE EXCEPTION 'Restrictive reading policy missing'; END IF;
    PERFORM set_config('request.jwt.claim.sub', '', true);
    BEGIN
      PERFORM public.account_closing_prices(te, co, CURRENT_DATE, ps, pg);
      RAISE EXCEPTION 'Anonymous price check accepted' USING ERRCODE = 'Z0002';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM <> 'Authentification requise' THEN RAISE; END IF;
    END;
    -- Roll back transaction-local identity changes even when every assertion passed.
    RAISE EXCEPTION 'regression_passed' USING ERRCODE = 'Z0001';
  EXCEPTION WHEN SQLSTATE 'Z0001' THEN
    RAISE NOTICE 'PASS: official prices, forged prices, missing country, anonymous caller, station scope and restrictive policy';
  END;
END $tests$;