CREATE INDEX IF NOT EXISTS perequation_collected_rates_country_idx ON public.perequation_collected_rates(country_id);
REVOKE UPDATE, DELETE ON public.perequation_collected_rates FROM authenticated;
CREATE POLICY "Collected rates module guard" ON public.perequation_collected_rates AS RESTRICTIVE FOR ALL TO authenticated USING (public.is_module_enabled(tenant_id, country_id, 'perequation')) WITH CHECK (public.is_module_enabled(tenant_id, country_id, 'perequation'));
CREATE POLICY "Collected rates view permission" ON public.perequation_collected_rates AS RESTRICTIVE FOR SELECT TO authenticated USING ((select public.has_permission((select auth.uid()), 'perequation.view')));
CREATE POLICY "Collected rates write permission" ON public.perequation_collected_rates AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK ((select public.can_write_module((select auth.uid()), 'perequation')));

CREATE OR REPLACE FUNCTION public.perequation_site_setup_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF (NEW.gps_lat IS NOT NULL AND (NEW.gps_lat NOT BETWEEN -90 AND 90 OR NEW.gps_lat::text = 'NaN')) OR (NEW.gps_lng IS NOT NULL AND (NEW.gps_lng NOT BETWEEN -180 AND 180 OR NEW.gps_lng::text = 'NaN')) THEN RAISE EXCEPTION 'Coordonnées GPS invalides'; END IF;
  IF NEW.zone_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.perequation_zones z WHERE z.id=NEW.zone_id AND z.tenant_id=NEW.tenant_id AND z.country_id=NEW.country_id) THEN RAISE EXCEPTION 'Zone hors du périmètre du site'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER perequation_site_setup_guard BEFORE INSERT OR UPDATE OF gps_lat, gps_lng, zone_id ON public.stations FOR EACH ROW EXECUTE FUNCTION public.perequation_site_setup_guard();
CREATE TRIGGER perequation_site_setup_guard BEFORE INSERT OR UPDATE OF gps_lat, gps_lng, zone_id ON public.clients FOR EACH ROW EXECUTE FUNCTION public.perequation_site_setup_guard();

CREATE OR REPLACE FUNCTION public.perequation_togo_bordereau(_tenant uuid, _country uuid, _from date, _to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL OR NOT can_access_tenant_country(_uid, _tenant, _country) OR NOT has_permission(_uid, 'perequation.view') OR NOT is_module_enabled(_tenant, _country, 'perequation') OR NOT EXISTS(SELECT 1 FROM countries WHERE id=_country AND upper(iso_code) IN ('TGO','TG')) THEN
    RAISE EXCEPTION 'Accès refusé' USING ERRCODE = '42501';
  END IF;
  IF _from IS NULL OR _to IS NULL OR _from > _to THEN RAISE EXCEPTION 'Période invalide'; END IF;
  RETURN coalesce((SELECT jsonb_agg(r ORDER BY r.delivery_date, r.be_number, r.site) FROM (
    SELECT d.id, coalesce(x.discharge_date,(d.delivered_at AT TIME ZONE 'UTC')::date) AS delivery_date,
      t.reference AS trip_reference,
      (SELECT lo.number FROM depot_lifting_orders lo WHERE lo.trip_id=t.id AND lo.tenant_id=_tenant AND lo.country_id=_country ORDER BY lo.created_at LIMIT 1) AS be_number,
      (SELECT n.number FROM logistics_delivery_notes n WHERE n.trip_id=t.id AND n.tenant_id=_tenant AND n.country_id=_country AND (n.station_id=l.station_id OR n.client_id=l.client_id) ORDER BY n.created_at LIMIT 1) AS bl_number,
      v.registration AS truck, l.destination_type, coalesce(s.name,c.name) AS site,
      coalesce(s.perequation_locality,c.perequation_locality,s.location) AS locality,
      z.id AS zone_id,z.name AS zone,coalesce(s.gps_lat,c.gps_lat) AS gps_lat,coalesce(s.gps_lng,c.gps_lng) AS gps_lng,
      CASE WHEN lower(p.code) IN ('ago','gasoil') OR lower(p.name) LIKE '%gasoil%' THEN 'gasoil' ELSE 'super' END AS product,
      CASE WHEN l.destination_type='station' THEN x.qty_bl ELSE d.qty_delivered END AS quantity,
      (SELECT pr.rate_per_liter FROM perequation_rates pr WHERE pr.zone_id=z.id AND pr.tenant_id=_tenant AND pr.country_id=_country
        AND pr.product_type=CASE WHEN lower(p.code) IN ('ago','gasoil') OR lower(p.name) LIKE '%gasoil%' THEN 'gasoil' ELSE 'super' END
        AND pr.effective_from<=coalesce(x.discharge_date,(d.delivered_at AT TIME ZONE 'UTC')::date) ORDER BY pr.effective_from DESC,pr.created_at DESC LIMIT 1) AS transport_rate,
      (SELECT cr.rate_per_liter FROM perequation_collected_rates cr WHERE cr.tenant_id=_tenant AND cr.country_id=_country AND cr.effective_from<=coalesce(x.discharge_date,(d.delivered_at AT TIME ZONE 'UTC')::date) ORDER BY cr.effective_from DESC LIMIT 1) AS collected_rate
    FROM logistics_load_deliveries d
    JOIN logistics_trip_loads l ON l.id=d.load_id AND l.tenant_id=_tenant AND l.country_id=_country
    JOIN logistics_trips t ON t.id=d.trip_id AND t.tenant_id=_tenant AND t.country_id=_country
    LEFT JOIN logistics_discharges x ON x.load_id=l.id AND x.tenant_id=_tenant AND x.country_id=_country
    LEFT JOIN logistics_vehicles v ON v.id=t.truck_id AND v.tenant_id=_tenant AND v.country_id=_country
    LEFT JOIN petroleum_products p ON p.id=l.product_id AND p.tenant_id=_tenant AND p.country_id=_country
    LEFT JOIN stations s ON s.id=l.station_id AND s.tenant_id=_tenant AND s.country_id=_country
    LEFT JOIN clients c ON c.id=l.client_id AND c.tenant_id=_tenant AND c.country_id=_country
    LEFT JOIN perequation_zones z ON z.id=coalesce(s.zone_id,c.zone_id) AND z.tenant_id=_tenant AND z.country_id=_country
    WHERE d.tenant_id=_tenant AND d.country_id=_country
      AND (l.destination_type='client' OR x.id IS NOT NULL)
      AND coalesce(x.discharge_date,(d.delivered_at AT TIME ZONE 'UTC')::date) BETWEEN _from AND _to
      AND (NOT EXISTS(SELECT 1 FROM station_assignments a WHERE a.user_id=_uid) OR l.station_id IN (SELECT a.station_id FROM station_assignments a WHERE a.user_id=_uid))
  ) r),'[]'::jsonb);
END $$;
REVOKE EXECUTE ON FUNCTION public.perequation_togo_bordereau(uuid,uuid,date,date) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.perequation_togo_bordereau(uuid,uuid,date,date) TO authenticated,service_role;