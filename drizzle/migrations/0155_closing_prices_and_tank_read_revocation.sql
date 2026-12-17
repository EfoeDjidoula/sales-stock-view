CREATE OR REPLACE FUNCTION public.account_closing_prices(_tenant uuid, _country uuid, _date date, _super numeric, _gasoil numeric)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE ps numeric; pg numeric; iso text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentification requise'; END IF;
  IF _super IS NULL OR _gasoil IS NULL OR _super <= 0 OR _gasoil <= 0 OR _super::text IN ('NaN','Infinity','-Infinity') OR _gasoil::text IN ('NaN','Infinity','-Infinity') THEN
    RAISE EXCEPTION 'Prix retenus invalides';
  END IF;
  IF public.is_platform_admin(auth.uid()) OR public.has_permission(auth.uid(), 'price_structures.edit') THEN
    RETURN jsonb_build_object('super', _super, 'gasoil', _gasoil);
  END IF;
  SELECT super_price, gasoil_price INTO ps, pg FROM public.price_structures
    WHERE tenant_id = _tenant AND country_id = _country AND is_active AND effective_date <= _date
    ORDER BY effective_date DESC LIMIT 1;
  SELECT iso_code INTO iso FROM public.countries WHERE id = _country;
  IF iso = 'BJ' THEN
    IF COALESCE(ps, 0) <= 0 THEN ps := 695; END IF;
    IF COALESCE(pg, 0) <= 0 THEN pg := 720; END IF;
  END IF;
  IF COALESCE(ps,0) <= 0 OR COALESCE(pg,0) <= 0 THEN
    RAISE EXCEPTION 'Aucune structure de prix applicable à cette date dans ce pays';
  END IF;
  IF _super IS DISTINCT FROM ps OR _gasoil IS DISTINCT FROM pg THEN
    RAISE EXCEPTION 'Les prix de valorisation doivent correspondre aux prix officiels du pays à la date du contrôle. Actualisez les prix.';
  END IF;
  RETURN jsonb_build_object('super', ps, 'gasoil', pg);
END $$;
REVOKE ALL ON FUNCTION public.account_closing_prices(uuid, uuid, date, numeric, numeric) FROM PUBLIC, anon, authenticated;

DO $patch$
DECLARE definition text; needle text := '    -- Recalcul serveur : l''écran ne fait que proposer, le serveur décide';
BEGIN
  SELECT pg_get_functiondef('public.account_closing_action(text,jsonb)'::regprocedure) INTO definition;
  IF position(needle IN definition) = 0 THEN RAISE EXCEPTION 'Account closing action changed: price check insertion point missing'; END IF;
  definition := replace(definition, needle,
    '    srv := public.account_closing_prices(st.tenant_id, st.country_id, _ctrl, (d->>''price_super'')::numeric, (d->>''price_gasoil'')::numeric);' || E'\n' ||
    '    d := d || jsonb_build_object(''price_super'', srv->''super'', ''price_gasoil'', srv->''gasoil'');' || E'\n' || needle);
  EXECUTE definition;
END $patch$;

CREATE POLICY "Station scope select" ON public.index_tank_readings AS RESTRICTIVE FOR SELECT TO authenticated
USING (public.station_in_my_scope(station_id));