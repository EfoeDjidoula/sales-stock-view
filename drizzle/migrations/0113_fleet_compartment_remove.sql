CREATE OR REPLACE FUNCTION public.logistics_compartment_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('lumatek.comp_remove', true) = OLD.id::text
     AND NOT EXISTS (SELECT 1 FROM public.logistics_trip_loads WHERE compartment_id = OLD.id) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'Suppression interdite';
END $$;
DROP TRIGGER IF EXISTS no_delete ON public.logistics_compartments;
CREATE TRIGGER no_delete BEFORE DELETE ON public.logistics_compartments FOR EACH ROW EXECUTE FUNCTION public.logistics_compartment_no_delete();

CREATE OR REPLACE FUNCTION public.logistics_compartment_remove(_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.logistics_compartments;
BEGIN
  IF NOT has_permission(auth.uid(), 'fleet.edit') THEN RAISE EXCEPTION 'Droit fleet.edit requis'; END IF;
  SELECT * INTO c FROM logistics_compartments WHERE id = _id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Compartiment introuvable'; END IF;
  IF NOT can_access_tenant_country(auth.uid(), c.tenant_id, c.country_id) THEN RAISE EXCEPTION 'Hors périmètre'; END IF;
  IF EXISTS (SELECT 1 FROM logistics_trip_loads WHERE compartment_id = _id) THEN
    RAISE EXCEPTION 'Compartiment % déjà utilisé dans un chargement : retrait impossible', c.position;
  END IF;
  PERFORM set_config('lumatek.comp_remove', _id::text, true);
  DELETE FROM logistics_compartments WHERE id = _id;
  PERFORM set_config('lumatek.comp_remove', '', true);
END $$;
REVOKE EXECUTE ON FUNCTION public.logistics_compartment_remove(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.logistics_compartment_remove(uuid) TO authenticated;