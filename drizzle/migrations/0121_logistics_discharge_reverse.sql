CREATE TABLE public.logistics_discharge_reversals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  discharge_id uuid NOT NULL,
  tenant_id uuid NOT NULL, country_id uuid NOT NULL,
  trip_id uuid NOT NULL, load_id uuid NOT NULL, station_id uuid NOT NULL, tank_id uuid NOT NULL, product_id uuid NOT NULL,
  qty_bl numeric NOT NULL, gauge_before numeric NOT NULL, gauge_after numeric NOT NULL,
  discharge_date date, stock_movement_id uuid, reversal_movement_id uuid,
  snapshot jsonb NOT NULL, reason text NOT NULL, author_id uuid, author_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.logistics_discharge_reversals TO authenticated;
GRANT ALL ON public.logistics_discharge_reversals TO service_role;
ALTER TABLE public.logistics_discharge_reversals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "scoped read" ON public.logistics_discharge_reversals FOR SELECT TO authenticated
  USING ((select public.can_access_tenant_country((select auth.uid()), tenant_id, country_id)));
CREATE INDEX logistics_discharge_reversals_scope_idx ON public.logistics_discharge_reversals(tenant_id, country_id, created_at DESC);
CREATE TRIGGER logistics_discharge_reversals_immutable BEFORE UPDATE OR DELETE ON public.logistics_discharge_reversals
  FOR EACH ROW EXECUTE FUNCTION public.logistics_immutable();

CREATE OR REPLACE FUNCTION public.logistics_discharge_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('lumatek.discharge_reverse', true) = OLD.id::text THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'Historique immuable';
END $$;
DROP TRIGGER IF EXISTS logistics_discharges_immutable ON public.logistics_discharges;
CREATE TRIGGER logistics_discharges_immutable BEFORE UPDATE OR DELETE ON public.logistics_discharges
  FOR EACH ROW EXECUTE FUNCTION public.logistics_discharge_guard();

CREATE OR REPLACE FUNCTION public.logistics_discharge_reverse(_id uuid, _reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); d record; t record; mv uuid; rid uuid; dd date; tz text;
BEGIN
  SELECT * INTO d FROM logistics_discharges WHERE id = _id FOR UPDATE;
  IF NOT FOUND OR NOT can_access_tenant_country(uid, d.tenant_id, d.country_id) THEN RAISE EXCEPTION 'Dépotage introuvable'; END IF;
  IF NOT tenant_write_allowed(d.tenant_id) THEN RAISE EXCEPTION 'Licence en lecture seule'; END IF;
  IF NOT (is_platform_admin(uid) OR has_permission(uid, 'supplies.validate')) THEN RAISE EXCEPTION 'Droit supplies.validate requis'; END IF;
  IF NOT station_in_my_scope(d.station_id) THEN RAISE EXCEPTION 'Station hors de votre périmètre'; END IF;
  IF COALESCE(btrim(_reason), '') = '' THEN RAISE EXCEPTION 'Un motif est obligatoire'; END IF;
  SELECT COALESCE(c.timezone, 'Africa/Porto-Novo') INTO tz FROM countries c WHERE c.id = d.country_id;
  dd := COALESCE(d.discharge_date, (d.created_at AT TIME ZONE COALESCE(tz, 'Africa/Porto-Novo'))::date);
  IF EXISTS (SELECT 1 FROM index_entries e WHERE e.station_id = d.station_id AND e.entry_date >= dd AND e.status = 'valide') THEN
    RAISE EXCEPTION 'Annulation impossible : une saisie d''index validée existe à partir du %', to_char(dd, 'DD/MM/YYYY');
  END IF;
  IF EXISTS (SELECT 1 FROM perequation_entries p WHERE p.discharge_id = _id AND p.status <> 'pending') THEN
    RAISE EXCEPTION 'Annulation impossible : la péréquation de ce dépotage est déjà réclamée';
  END IF;
  SELECT * INTO t FROM logistics_trips WHERE id = d.trip_id FOR UPDATE;
  IF d.stock_booked THEN
    INSERT INTO stock_movements(tenant_id,country_id,location_type,station_id,tank_id,product_id,movement_type,quantity,reason,reference,movement_date)
    VALUES (d.tenant_id,d.country_id,'station',d.station_id,d.tank_id,d.product_id,'adjustment_out',d.qty_bl,
      'Annulation dépotage compartiment ' || COALESCE(t.reference,'') || ' : ' || btrim(_reason), t.reference,
      CASE WHEN dd = current_date THEN now() ELSE (dd::timestamp + time '12:00') END)
    RETURNING id INTO mv;
  END IF;
  INSERT INTO logistics_discharge_reversals(discharge_id,tenant_id,country_id,trip_id,load_id,station_id,tank_id,product_id,qty_bl,gauge_before,gauge_after,discharge_date,stock_movement_id,reversal_movement_id,snapshot,reason,author_id,author_name)
  VALUES (d.id,d.tenant_id,d.country_id,d.trip_id,d.load_id,d.station_id,d.tank_id,d.product_id,d.qty_bl,d.gauge_before,d.gauge_after,dd,d.stock_movement_id,mv,to_jsonb(d),btrim(_reason),uid,(SELECT full_name FROM profiles WHERE user_id = uid))
  RETURNING id INTO rid;
  DELETE FROM perequation_entries WHERE discharge_id = _id AND status = 'pending';
  PERFORM set_config('lumatek.discharge_reverse', _id::text, true);
  DELETE FROM logistics_discharges WHERE id = _id;
  PERFORM set_config('lumatek.discharge_reverse', '', true);
  INSERT INTO logistics_trip_events(tenant_id,country_id,trip_id,action,from_status,to_status,reason,data,author_id)
  VALUES (d.tenant_id,d.country_id,d.trip_id,'discharge_reverse',t.status,t.status,
    format('Dépotage annulé (BL %s L, jaugé %s L, date %s) : %s', d.qty_bl, d.gauge_after - d.gauge_before, to_char(dd,'DD/MM/YYYY'), btrim(_reason)),
    jsonb_build_object('reversal_id', rid, 'load_id', d.load_id, 'movement_id', mv), uid);
  UPDATE index_tank_readings r SET updated_at = now()
   WHERE r.tank_id = d.tank_id AND r.entry_date = dd
     AND EXISTS (SELECT 1 FROM index_entries e WHERE e.id = r.entry_id AND e.status <> 'valide');
  RETURN rid;
END $$;
REVOKE EXECUTE ON FUNCTION public.logistics_discharge_reverse(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.logistics_discharge_reverse(uuid, text) TO authenticated;