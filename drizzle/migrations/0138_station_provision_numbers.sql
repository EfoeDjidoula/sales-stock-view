ALTER TABLE public.logistics_trip_loads ADD COLUMN IF NOT EXISTS provision_number text;

CREATE OR REPLACE FUNCTION public.station_provision_prefix(_station uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT rpad(left(upper(regexp_replace(translate(coalesce(name,''),'àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ','aaaeeeeiioouuucAAAEEEEIIOOUUUC'),'[^A-Za-z]','','g')),3),3,'X') FROM stations WHERE id = _station
$$;
REVOKE EXECUTE ON FUNCTION public.station_provision_prefix(uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.logistics_load_provision_number() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p text; y text := to_char(coalesce(NEW.created_at, now()),'YY'); n int;
BEGIN
  IF TG_OP = 'UPDATE' THEN NEW.provision_number := OLD.provision_number; END IF;
  IF NEW.provision_number IS NOT NULL OR NEW.destination_type <> 'station' OR NEW.station_id IS NULL THEN RETURN NEW; END IF;
  p := station_provision_prefix(NEW.station_id) || '-' || y || '-';
  PERFORM pg_advisory_xact_lock(hashtext('prov:' || NEW.station_id || y));
  SELECT coalesce(max(substring(provision_number from length(p)+1)::int),0)+1 INTO n
    FROM logistics_trip_loads WHERE station_id = NEW.station_id AND provision_number LIKE p || '%' AND substring(provision_number from length(p)+1) ~ '^\d+$';
  NEW.provision_number := p || lpad(n::text, 3, '0');
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.logistics_load_provision_number() FROM public, anon, authenticated;

ALTER TABLE public.logistics_trip_loads DISABLE TRIGGER loads_lock;
ALTER TABLE public.logistics_trip_loads DISABLE TRIGGER zz_audit;
WITH o AS (
  SELECT l.id, station_provision_prefix(l.station_id) || '-' || to_char(l.created_at,'YY') || '-' ||
    lpad(row_number() OVER (PARTITION BY l.station_id, to_char(l.created_at,'YY') ORDER BY l.created_at, l.id)::text, 3, '0') num
  FROM logistics_trip_loads l WHERE l.destination_type = 'station' AND l.station_id IS NOT NULL AND l.provision_number IS NULL
)
UPDATE logistics_trip_loads l SET provision_number = o.num FROM o WHERE o.id = l.id;
ALTER TABLE public.logistics_trip_loads ENABLE TRIGGER loads_lock;
ALTER TABLE public.logistics_trip_loads ENABLE TRIGGER zz_audit;

DROP TRIGGER IF EXISTS logistics_load_provision_number ON public.logistics_trip_loads;
CREATE TRIGGER logistics_load_provision_number BEFORE INSERT OR UPDATE ON public.logistics_trip_loads FOR EACH ROW EXECUTE FUNCTION public.logistics_load_provision_number();
CREATE UNIQUE INDEX IF NOT EXISTS logistics_trip_loads_provision_number_key ON public.logistics_trip_loads(provision_number) WHERE provision_number IS NOT NULL;