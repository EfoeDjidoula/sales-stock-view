ALTER TABLE public.stations ADD COLUMN IF NOT EXISTS gps_lat numeric, ADD COLUMN IF NOT EXISTS gps_lng numeric;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS gps_lat numeric, ADD COLUMN IF NOT EXISTS gps_lng numeric,
  ADD COLUMN IF NOT EXISTS perequation_locality text,
  ADD COLUMN IF NOT EXISTS zone_id uuid REFERENCES public.perequation_zones(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS clients_zone_idx ON public.clients(zone_id);

CREATE TABLE public.perequation_collected_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id),
  country_id uuid NOT NULL REFERENCES public.countries(id),
  rate_per_liter numeric NOT NULL CHECK (rate_per_liter >= 0),
  effective_from date NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, country_id, effective_from)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.perequation_collected_rates TO authenticated;
GRANT ALL ON public.perequation_collected_rates TO service_role;
ALTER TABLE public.perequation_collected_rates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Collected rates read" ON public.perequation_collected_rates FOR SELECT TO authenticated
  USING ((select public.can_access_tenant_country((select auth.uid()), tenant_id, country_id)));
CREATE POLICY "Collected rates insert" ON public.perequation_collected_rates FOR INSERT TO authenticated
  WITH CHECK ((select public.can_access_tenant_country((select auth.uid()), tenant_id, country_id)) AND (select public.has_permission((select auth.uid()), 'perequation.edit')) AND public.tenant_write_allowed(tenant_id));
CREATE POLICY "Collected rates update" ON public.perequation_collected_rates FOR UPDATE TO authenticated
  USING ((select public.can_access_tenant_country((select auth.uid()), tenant_id, country_id)) AND (select public.has_permission((select auth.uid()), 'perequation.edit')))
  WITH CHECK ((select public.can_access_tenant_country((select auth.uid()), tenant_id, country_id)) AND (select public.has_permission((select auth.uid()), 'perequation.edit')) AND public.tenant_write_allowed(tenant_id));
CREATE POLICY "Collected rates delete" ON public.perequation_collected_rates FOR DELETE TO authenticated
  USING ((select public.can_access_tenant_country((select auth.uid()), tenant_id, country_id)) AND (select public.has_permission((select auth.uid()), 'perequation.delete')));
CREATE TRIGGER zz_audit AFTER INSERT OR DELETE OR UPDATE ON public.perequation_collected_rates FOR EACH ROW EXECUTE FUNCTION public.audit_row_change('perequation');

CREATE OR REPLACE FUNCTION public.perequation_togo_bordereau(_tenant uuid, _country uuid, _from date, _to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL OR NOT can_access_tenant_country(_uid, _tenant, _country) OR NOT has_permission(_uid, 'perequation.view') THEN
    RAISE EXCEPTION 'Accès refusé' USING ERRCODE = '42501';
  END IF;
  RETURN coalesce((SELECT jsonb_agg(r ORDER BY r.delivery_date, r.be_number, r.site) FROM (
    SELECT d.id, (d.delivered_at AT TIME ZONE 'UTC')::date AS delivery_date,
      t.reference AS trip_reference,
      (SELECT lo.number FROM depot_lifting_orders lo WHERE lo.trip_id = t.id ORDER BY lo.created_at LIMIT 1) AS be_number,
      (SELECT n.number FROM logistics_delivery_notes n WHERE n.trip_id = t.id
         AND (n.station_id = l.station_id OR n.client_id = l.client_id) ORDER BY n.created_at LIMIT 1) AS bl_number,
      v.registration AS truck,
      l.destination_type,
      coalesce(s.name, c.name) AS site,
      coalesce(s.perequation_locality, c.perequation_locality, s.location) AS locality,
      z.id AS zone_id, z.name AS zone,
      coalesce(s.gps_lat, c.gps_lat) AS gps_lat, coalesce(s.gps_lng, c.gps_lng) AS gps_lng,
      CASE WHEN lower(p.code) IN ('ago','gasoil') OR lower(p.name) LIKE '%gasoil%' THEN 'gasoil' ELSE 'super' END AS product,
      d.qty_delivered AS quantity,
      (SELECT pr.rate_per_liter FROM perequation_rates pr WHERE pr.zone_id = z.id
         AND pr.product_type = CASE WHEN lower(p.code) IN ('ago','gasoil') OR lower(p.name) LIKE '%gasoil%' THEN 'gasoil' ELSE 'super' END
         AND pr.effective_from <= (d.delivered_at AT TIME ZONE 'UTC')::date ORDER BY pr.effective_from DESC LIMIT 1) AS transport_rate,
      (SELECT cr.rate_per_liter FROM perequation_collected_rates cr WHERE cr.tenant_id = _tenant AND cr.country_id = _country
         AND cr.effective_from <= (d.delivered_at AT TIME ZONE 'UTC')::date ORDER BY cr.effective_from DESC LIMIT 1) AS collected_rate
    FROM logistics_load_deliveries d
    JOIN logistics_trip_loads l ON l.id = d.load_id
    JOIN logistics_trips t ON t.id = d.trip_id
    LEFT JOIN logistics_vehicles v ON v.id = t.truck_id
    LEFT JOIN petroleum_products p ON p.id = l.product_id
    LEFT JOIN stations s ON s.id = l.station_id
    LEFT JOIN clients c ON c.id = l.client_id
    LEFT JOIN perequation_zones z ON z.id = coalesce(s.zone_id, c.zone_id)
    WHERE d.tenant_id = _tenant AND d.country_id = _country
      AND (d.delivered_at AT TIME ZONE 'UTC')::date BETWEEN _from AND _to
  ) r), '[]'::jsonb);
END $$;
REVOKE EXECUTE ON FUNCTION public.perequation_togo_bordereau(uuid, uuid, date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.perequation_togo_bordereau(uuid, uuid, date, date) TO authenticated, service_role;