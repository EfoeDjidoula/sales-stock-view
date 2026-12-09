DROP INDEX IF EXISTS public.logistics_trip_loads_provision_number_key;

CREATE OR REPLACE FUNCTION public.logistics_load_provision_number() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p text; y text := to_char(coalesce(NEW.created_at, now()),'YY'); n int; ex text;
BEGIN
  IF TG_OP = 'UPDATE' THEN NEW.provision_number := OLD.provision_number; END IF;
  IF NEW.provision_number IS NOT NULL OR NEW.destination_type <> 'station' OR NEW.station_id IS NULL THEN RETURN NEW; END IF;
  p := station_provision_prefix(NEW.station_id) || '-' || y || '-';
  PERFORM pg_advisory_xact_lock(hashtext('prov:' || NEW.station_id || y));
  SELECT provision_number INTO ex FROM logistics_trip_loads WHERE trip_id = NEW.trip_id AND station_id = NEW.station_id AND provision_number IS NOT NULL LIMIT 1;
  IF ex IS NOT NULL THEN NEW.provision_number := ex; RETURN NEW; END IF;
  SELECT coalesce(max(substring(provision_number from length(p)+1)::int),0)+1 INTO n
    FROM logistics_trip_loads WHERE station_id = NEW.station_id AND provision_number LIKE p || '%' AND substring(provision_number from length(p)+1) ~ '^\d+$';
  NEW.provision_number := p || lpad(n::text, 3, '0');
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.logistics_load_provision_number() FROM public, anon, authenticated;

ALTER TABLE public.logistics_trip_loads DISABLE TRIGGER loads_lock;
ALTER TABLE public.logistics_trip_loads DISABLE TRIGGER zz_audit;
ALTER TABLE public.logistics_trip_loads DISABLE TRIGGER logistics_load_provision_number;
WITH g AS (
  SELECT trip_id, station_id, min(created_at) c FROM logistics_trip_loads
  WHERE destination_type = 'station' AND station_id IS NOT NULL GROUP BY 1,2
), o AS (
  SELECT trip_id, station_id, station_provision_prefix(station_id) || '-' || to_char(c,'YY') || '-' ||
    lpad(row_number() OVER (PARTITION BY station_id, to_char(c,'YY') ORDER BY c, trip_id)::text, 3, '0') num FROM g
)
UPDATE logistics_trip_loads l SET provision_number = o.num FROM o WHERE o.trip_id = l.trip_id AND o.station_id = l.station_id;
ALTER TABLE public.logistics_trip_loads ENABLE TRIGGER loads_lock;
ALTER TABLE public.logistics_trip_loads ENABLE TRIGGER zz_audit;
ALTER TABLE public.logistics_trip_loads ENABLE TRIGGER logistics_load_provision_number;