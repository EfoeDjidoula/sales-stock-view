ALTER TABLE public.stations ADD COLUMN IF NOT EXISTS perequation_locality text;

UPDATE public.stations s SET perequation_locality = l.name
FROM public.perequation_zones z JOIN public.perequation_localities l
  ON l.tenant_id = z.tenant_id AND l.country_id = z.country_id AND lower(l.name) = lower(z.name)
WHERE s.zone_id = z.id AND s.perequation_locality IS NULL;

CREATE OR REPLACE FUNCTION public.perequation_build_tier_zones(_tenant uuid, _country uuid, _effective date, _user uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t record; _zone uuid; n int := 0;
BEGIN
  FOR t IN SELECT coalesce(nullif(tier,''), 'T'||rate_per_liter::text) AS tier, rate_per_liter,
                  string_agg(name, ', ' ORDER BY name) AS locs, count(*) AS nb, min(distance_km) dmin, max(distance_km) dmax
           FROM perequation_localities WHERE tenant_id = _tenant AND country_id = _country
           GROUP BY 1, 2 ORDER BY 2 LOOP
    INSERT INTO perequation_zones(name, description, tenant_id, country_id, created_by)
    VALUES ('Zone ' || regexp_replace(t.tier, '^Z', ''), '', _tenant, _country, _user)
    ON CONFLICT (tenant_id, country_id, name) DO NOTHING;
    SELECT id INTO _zone FROM perequation_zones WHERE tenant_id = _tenant AND country_id = _country AND name = 'Zone ' || regexp_replace(t.tier, '^Z', '');
    UPDATE perequation_zones SET description = t.rate_per_liter || ' F/L · ' || t.nb || ' localités (' || coalesce(t.dmin::text,'?') || '–' || coalesce(t.dmax::text,'?') || ' km) : ' || t.locs, updated_at = now() WHERE id = _zone;
    DELETE FROM perequation_rates WHERE zone_id = _zone AND effective_from = _effective;
    INSERT INTO perequation_rates(zone_id, product_type, rate_per_liter, effective_from, created_by, tenant_id, country_id)
    VALUES (_zone, 'super', t.rate_per_liter, _effective, _user, _tenant, _country),
           (_zone, 'gasoil', t.rate_per_liter, _effective, _user, _tenant, _country);
    UPDATE stations s SET zone_id = _zone FROM perequation_localities l
      WHERE s.tenant_id = _tenant AND s.country_id = _country AND l.tenant_id = _tenant AND l.country_id = _country
        AND lower(l.name) = lower(s.perequation_locality) AND coalesce(nullif(l.tier,''), 'T'||l.rate_per_liter::text) = t.tier;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.perequation_build_tier_zones(uuid, uuid, date, uuid) FROM public, anon, authenticated;

DO $$ DECLARE r record; _old uuid[]; BEGIN
  FOR r IN SELECT DISTINCT l.tenant_id, l.country_id, min(l.effective_from) eff,
             (SELECT created_by FROM perequation_zones z WHERE z.tenant_id = l.tenant_id AND z.country_id = l.country_id LIMIT 1) usr
           FROM perequation_localities l GROUP BY l.tenant_id, l.country_id LOOP
    SELECT array_agg(id) INTO _old FROM perequation_zones WHERE tenant_id = r.tenant_id AND country_id = r.country_id AND name !~ '^Zone [0-9]+$';
    PERFORM public.perequation_build_tier_zones(r.tenant_id, r.country_id, r.eff, r.usr);
    UPDATE perequation_entries e SET zone_id = s.zone_id FROM stations s WHERE e.station_id = s.id AND e.zone_id = ANY(_old);
    DELETE FROM perequation_zones WHERE id = ANY(_old);
    PERFORM public.perequation_sync_discharge(id) FROM logistics_discharges WHERE tenant_id = r.tenant_id AND country_id = r.country_id;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.perequation_import_grid(_tenant uuid, _country uuid, _effective date, _grid jsonb, _stations jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE g jsonb; s jsonb; _st record; nl int := 0; ns int := 0; nz int := 0;
BEGIN
  IF NOT (public.can_access_tenant_country(auth.uid(), _tenant, _country)
          AND (public.has_permission(auth.uid(), 'perequation.edit') OR public.is_platform_admin(auth.uid()))) THEN
    RAISE EXCEPTION 'Droit péréquation requis';
  END IF;
  IF _effective IS NULL THEN RAISE EXCEPTION 'Date d''effet obligatoire'; END IF;
  IF jsonb_typeof(_grid) <> 'array' OR jsonb_array_length(_grid) = 0 THEN RAISE EXCEPTION 'Grille vide'; END IF;

  DELETE FROM perequation_localities WHERE tenant_id = _tenant AND country_id = _country;
  FOR g IN SELECT * FROM jsonb_array_elements(_grid) LOOP
    IF coalesce(trim(g->>'name'),'') = '' OR (g->>'rate') IS NULL OR (g->>'rate')::numeric < 0 THEN
      RAISE EXCEPTION 'Ligne de grille invalide : %', g;
    END IF;
    INSERT INTO perequation_localities(tenant_id, country_id, name, distance_km, rate_per_liter, tier, effective_from, imported_by)
    VALUES (_tenant, _country, trim(g->>'name'), nullif(g->>'distance','')::numeric, (g->>'rate')::numeric, nullif(trim(g->>'tier'),''), _effective, auth.uid())
    ON CONFLICT (tenant_id, country_id, name) DO UPDATE SET distance_km = EXCLUDED.distance_km, rate_per_liter = EXCLUDED.rate_per_liter, tier = EXCLUDED.tier;
    nl := nl + 1;
  END LOOP;

  FOR s IN SELECT * FROM jsonb_array_elements(coalesce(_stations, '[]'::jsonb)) LOOP
    SELECT * INTO _st FROM stations WHERE id = (s->>'station_id')::uuid AND tenant_id = _tenant AND country_id = _country;
    IF NOT FOUND THEN CONTINUE; END IF;
    IF NOT EXISTS (SELECT 1 FROM perequation_localities WHERE tenant_id = _tenant AND country_id = _country AND lower(name) = lower(trim(s->>'locality'))) THEN
      RAISE EXCEPTION 'Localité « % » (station %) absente de la grille', s->>'locality', _st.name;
    END IF;
    UPDATE stations SET perequation_locality = trim(s->>'locality') WHERE id = _st.id;
    ns := ns + 1;
  END LOOP;

  nz := public.perequation_build_tier_zones(_tenant, _country, _effective, auth.uid());
  PERFORM public.perequation_sync_discharge(id) FROM logistics_discharges WHERE tenant_id = _tenant AND country_id = _country;
  RETURN jsonb_build_object('localities', nl, 'stations', ns, 'zones', nz, 'rates', nz * 2);
END $$;
REVOKE EXECUTE ON FUNCTION public.perequation_import_grid(uuid, uuid, date, jsonb, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.perequation_import_grid(uuid, uuid, date, jsonb, jsonb) TO authenticated;