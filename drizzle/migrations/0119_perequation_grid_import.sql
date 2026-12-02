ALTER TABLE public.perequation_zones DROP CONSTRAINT IF EXISTS perequation_zones_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS perequation_zones_scope_name_key ON public.perequation_zones(tenant_id, country_id, name);

CREATE TABLE public.perequation_localities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id),
  country_id uuid NOT NULL REFERENCES public.countries(id),
  name text NOT NULL,
  distance_km numeric,
  rate_per_liter numeric NOT NULL CHECK (rate_per_liter >= 0),
  tier text,
  effective_from date NOT NULL,
  imported_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, country_id, name)
);
GRANT SELECT ON public.perequation_localities TO authenticated;
GRANT ALL ON public.perequation_localities TO service_role;
ALTER TABLE public.perequation_localities ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Scoped read localities" ON public.perequation_localities FOR SELECT TO authenticated
  USING (public.can_access_tenant_country(auth.uid(), tenant_id, country_id));

CREATE OR REPLACE FUNCTION public.perequation_import_grid(_tenant uuid, _country uuid, _effective date, _grid jsonb, _stations jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE g jsonb; s jsonb; _zone uuid; _st record; _rate numeric; nl int := 0; ns int := 0; nr int := 0; z record;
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
    VALUES (_tenant, _country, trim(g->>'name'), nullif(g->>'distance','')::numeric, (g->>'rate')::numeric, g->>'tier', _effective, auth.uid())
    ON CONFLICT (tenant_id, country_id, name) DO UPDATE SET distance_km = EXCLUDED.distance_km, rate_per_liter = EXCLUDED.rate_per_liter, tier = EXCLUDED.tier;
    nl := nl + 1;
  END LOOP;

  FOR s IN SELECT * FROM jsonb_array_elements(coalesce(_stations, '[]'::jsonb)) LOOP
    SELECT * INTO _st FROM stations WHERE id = (s->>'station_id')::uuid AND tenant_id = _tenant AND country_id = _country;
    IF NOT FOUND THEN CONTINUE; END IF;
    IF NOT EXISTS (SELECT 1 FROM perequation_localities WHERE tenant_id = _tenant AND country_id = _country AND lower(name) = lower(trim(s->>'locality'))) THEN
      RAISE EXCEPTION 'Localité « % » (station %) absente de la grille', s->>'locality', _st.name;
    END IF;
    INSERT INTO perequation_zones(name, description, tenant_id, country_id, created_by)
    VALUES (trim(s->>'locality'), 'Localité de la grille officielle', _tenant, _country, auth.uid())
    ON CONFLICT (tenant_id, country_id, name) DO NOTHING;
    SELECT id INTO _zone FROM perequation_zones WHERE tenant_id = _tenant AND country_id = _country AND name = trim(s->>'locality');
    UPDATE stations SET zone_id = _zone WHERE id = _st.id;
    ns := ns + 1;
  END LOOP;

  FOR z IN SELECT pz.id, l.rate_per_liter FROM perequation_zones pz
           JOIN perequation_localities l ON l.tenant_id = pz.tenant_id AND l.country_id = pz.country_id AND lower(l.name) = lower(pz.name)
           WHERE pz.tenant_id = _tenant AND pz.country_id = _country LOOP
    DELETE FROM perequation_rates WHERE zone_id = z.id AND effective_from = _effective;
    INSERT INTO perequation_rates(zone_id, product_type, rate_per_liter, effective_from, created_by, tenant_id, country_id)
    VALUES (z.id, 'super', z.rate_per_liter, _effective, auth.uid(), _tenant, _country),
           (z.id, 'gasoil', z.rate_per_liter, _effective, auth.uid(), _tenant, _country);
    nr := nr + 2;
  END LOOP;

  PERFORM public.perequation_sync_discharge(id) FROM logistics_discharges WHERE tenant_id = _tenant AND country_id = _country;
  RETURN jsonb_build_object('localities', nl, 'stations', ns, 'rates', nr);
END $$;
REVOKE EXECUTE ON FUNCTION public.perequation_import_grid(uuid, uuid, date, jsonb, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.perequation_import_grid(uuid, uuid, date, jsonb, jsonb) TO authenticated;