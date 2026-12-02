ALTER TABLE public.perequation_entries
  ADD COLUMN IF NOT EXISTS discharge_id uuid UNIQUE REFERENCES public.logistics_discharges(id),
  ADD COLUMN IF NOT EXISTS trip_id uuid REFERENCES public.logistics_trips(id),
  ADD COLUMN IF NOT EXISTS vehicle_registration text,
  ADD COLUMN IF NOT EXISTS trip_reference text,
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual';
CREATE INDEX IF NOT EXISTS perequation_entries_trip_idx ON public.perequation_entries(trip_id);

CREATE OR REPLACE FUNCTION public.perequation_sync_discharge(_discharge uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d record; _ptype text; _zone uuid; _rate numeric; _bl text; _plate text; _ref text; _user uuid; _date date;
BEGIN
  SELECT x.*, t.reference, t.truck_id, t.created_by INTO d
  FROM logistics_discharges x JOIN logistics_trips t ON t.id = x.trip_id WHERE x.id = _discharge;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT CASE WHEN lower(code) IN ('ago','gasoil') OR lower(name) LIKE '%gasoil%' THEN 'gasoil' ELSE 'super' END
    INTO _ptype FROM petroleum_products WHERE id = d.product_id;
  _ptype := coalesce(_ptype, 'super');
  _date := coalesce(d.discharge_date, d.created_at::date);
  SELECT zone_id INTO _zone FROM stations WHERE id = d.station_id;
  SELECT rate_per_liter INTO _rate FROM perequation_rates
    WHERE zone_id = _zone AND product_type = _ptype AND effective_from <= _date
    ORDER BY effective_from DESC LIMIT 1;
  _rate := coalesce(_rate, 0);
  SELECT number INTO _bl FROM logistics_delivery_notes WHERE trip_id = d.trip_id AND station_id = d.station_id ORDER BY created_at LIMIT 1;
  SELECT registration INTO _plate FROM logistics_vehicles WHERE id = d.truck_id;
  _user := coalesce(d.author_id, d.created_by, auth.uid());
  INSERT INTO perequation_entries(user_id, station_id, zone_id, product_type, quantity_liters, delivery_date, bl_number,
    rate_per_liter, total_amount, status, tenant_id, country_id, discharge_id, trip_id, vehicle_registration, trip_reference, source)
  VALUES (_user, d.station_id, _zone, _ptype, d.qty_bl, _date, _bl, _rate, round(d.qty_bl * _rate), 'pending',
    d.tenant_id, d.country_id, d.id, d.trip_id, _plate, d.reference, 'auto')
  ON CONFLICT (discharge_id) DO UPDATE SET
    zone_id = EXCLUDED.zone_id, product_type = EXCLUDED.product_type, quantity_liters = EXCLUDED.quantity_liters,
    delivery_date = EXCLUDED.delivery_date, bl_number = EXCLUDED.bl_number, rate_per_liter = EXCLUDED.rate_per_liter,
    total_amount = EXCLUDED.total_amount, vehicle_registration = EXCLUDED.vehicle_registration, trip_reference = EXCLUDED.trip_reference
  WHERE perequation_entries.status = 'pending';
END $$;
REVOKE EXECUTE ON FUNCTION public.perequation_sync_discharge(uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.perequation_discharge_after()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.perequation_sync_discharge(NEW.id);
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.perequation_discharge_after() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS trg_perequation_from_discharge ON public.logistics_discharges;
CREATE TRIGGER trg_perequation_from_discharge AFTER INSERT ON public.logistics_discharges
  FOR EACH ROW EXECUTE FUNCTION public.perequation_discharge_after();

CREATE OR REPLACE FUNCTION public.perequation_resync(_tenant uuid, _country uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; n integer := 0;
BEGIN
  IF NOT (public.can_access_tenant_country(auth.uid(), _tenant, _country)
          AND (public.has_permission(auth.uid(), 'perequation.edit') OR public.has_permission(auth.uid(), 'perequation.create') OR public.is_platform_admin(auth.uid()))) THEN
    RAISE EXCEPTION 'Droit péréquation requis';
  END IF;
  FOR r IN SELECT id FROM logistics_discharges WHERE tenant_id = _tenant AND country_id = _country LOOP
    PERFORM public.perequation_sync_discharge(r.id); n := n + 1;
  END LOOP;
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.perequation_resync(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.perequation_resync(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.perequation_set_station_zone(_station uuid, _zone uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s record;
BEGIN
  SELECT * INTO s FROM stations WHERE id = _station;
  IF NOT FOUND OR NOT public.can_access_tenant_country(auth.uid(), s.tenant_id, s.country_id)
     OR NOT (public.has_permission(auth.uid(), 'perequation.edit') OR public.is_platform_admin(auth.uid())) THEN
    RAISE EXCEPTION 'Droit péréquation requis';
  END IF;
  IF _zone IS NOT NULL AND NOT EXISTS (SELECT 1 FROM perequation_zones WHERE id = _zone AND tenant_id = s.tenant_id AND country_id = s.country_id) THEN
    RAISE EXCEPTION 'Zone hors périmètre';
  END IF;
  UPDATE stations SET zone_id = _zone WHERE id = _station;
END $$;
REVOKE EXECUTE ON FUNCTION public.perequation_set_station_zone(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.perequation_set_station_zone(uuid, uuid) TO authenticated;

DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT id FROM public.logistics_discharges LOOP PERFORM public.perequation_sync_discharge(r.id); END LOOP;
END $$;