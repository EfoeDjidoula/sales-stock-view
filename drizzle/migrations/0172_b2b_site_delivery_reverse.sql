CREATE TABLE public.logistics_delivery_reversals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id uuid NOT NULL,
  tenant_id uuid NOT NULL, country_id uuid NOT NULL,
  trip_id uuid NOT NULL, load_id uuid NOT NULL, client_id uuid NOT NULL, product_id uuid,
  qty_planned numeric NOT NULL, qty_delivered numeric NOT NULL, delivered_at timestamptz NOT NULL,
  snapshot jsonb NOT NULL, consumption jsonb,
  reason text NOT NULL, author_id uuid, author_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.logistics_delivery_reversals FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.logistics_delivery_reversals TO authenticated;
GRANT ALL ON public.logistics_delivery_reversals TO service_role;
ALTER TABLE public.logistics_delivery_reversals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "scoped read" ON public.logistics_delivery_reversals FOR SELECT TO authenticated
  USING ((SELECT public.can_access_tenant_country((SELECT auth.uid()), tenant_id, country_id)));
CREATE POLICY "Granular read" ON public.logistics_delivery_reversals AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((SELECT public.is_platform_admin((SELECT auth.uid()))) OR EXISTS (
    SELECT 1 FROM unnest(ARRAY['depotages.view','supplies.view','transport.view','delivery_notes.view','b2b.view','clients.view']) c(c)
    WHERE public.has_permission((SELECT auth.uid()), c.c)));
CREATE INDEX logistics_delivery_reversals_scope_idx ON public.logistics_delivery_reversals(tenant_id, country_id, created_at DESC);
CREATE INDEX logistics_delivery_reversals_trip_idx ON public.logistics_delivery_reversals(trip_id);
CREATE TRIGGER logistics_delivery_reversals_immutable BEFORE UPDATE OR DELETE ON public.logistics_delivery_reversals
  FOR EACH ROW EXECUTE FUNCTION public.logistics_immutable();

-- Site deliveries stay immutable except for the audited reversal below.
CREATE OR REPLACE FUNCTION public.logistics_load_delivery_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('lumatek.site_delivery_reverse', true) = OLD.id::text THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'Historique immuable';
END $$;
DROP TRIGGER IF EXISTS immutable ON public.logistics_load_deliveries;
CREATE TRIGGER immutable BEFORE UPDATE OR DELETE ON public.logistics_load_deliveries
  FOR EACH ROW EXECUTE FUNCTION public.logistics_load_delivery_guard();

CREATE OR REPLACE FUNCTION public.b2b_consumption_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' AND OLD.delivery_id IS NOT NULL
     AND current_setting('lumatek.site_delivery_reverse', true) = OLD.delivery_id::text THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'Historique B2B immuable';
END $$;
DROP TRIGGER IF EXISTS b2b_consumptions_immutable ON public.b2b_consumptions;
CREATE TRIGGER b2b_consumptions_immutable BEFORE UPDATE OR DELETE ON public.b2b_consumptions
  FOR EACH ROW EXECUTE FUNCTION public.b2b_consumption_guard();
REVOKE EXECUTE ON FUNCTION public.logistics_load_delivery_guard() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.b2b_consumption_guard() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.logistics_site_delivery_reverse(_trip uuid, _client uuid, _reason text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); t record; d record; cons jsonb; n int := 0; new_status text; lines jsonb := '[]'::jsonb; site text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentification requise'; END IF;
  SELECT * INTO t FROM logistics_trips WHERE id = _trip FOR UPDATE;
  IF NOT FOUND OR NOT can_access_tenant_country(uid, t.tenant_id, t.country_id) THEN RAISE EXCEPTION 'Transport introuvable'; END IF;
  IF NOT tenant_write_allowed(t.tenant_id) THEN RAISE EXCEPTION 'Licence en lecture seule'; END IF;
  IF NOT (is_platform_admin(uid) OR has_permission(uid, 'supplies.validate')) THEN RAISE EXCEPTION 'Droit supplies.validate requis'; END IF;
  IF COALESCE(btrim(_reason), '') = '' THEN RAISE EXCEPTION 'Un motif est obligatoire'; END IF;
  IF t.status = 'cancelled' THEN RAISE EXCEPTION 'Transport annulé'; END IF;
  SELECT name INTO site FROM clients WHERE id = _client AND tenant_id = t.tenant_id AND country_id = t.country_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Site client introuvable'; END IF;
  IF NOT EXISTS (SELECT 1 FROM logistics_load_deliveries x JOIN logistics_trip_loads l ON l.id = x.load_id
                  WHERE x.trip_id = _trip AND l.destination_type = 'client' AND l.client_id = _client) THEN
    RAISE EXCEPTION 'Aucune livraison confirmée pour ce site sur ce transport'; END IF;
  IF EXISTS (SELECT 1 FROM logistics_load_deliveries x JOIN logistics_trip_loads l ON l.id = x.load_id
              JOIN b2b_consumptions c ON c.delivery_id = x.id JOIN b2b_invoice_lines il ON il.consumption_id = c.id
              WHERE x.trip_id = _trip AND l.destination_type = 'client' AND l.client_id = _client) THEN
    RAISE EXCEPTION 'Annulation impossible : cette livraison est déjà facturée'; END IF;
  IF EXISTS (SELECT 1 FROM logistics_delivery_notes dn
              WHERE dn.trip_id = _trip AND dn.client_id = _client AND dn.superseded_at IS NULL
                AND (dn.consignee_user IS NOT NULL OR EXISTS (SELECT 1 FROM logistics_delivery_note_signatures s WHERE s.note_id = dn.id AND s.role = 'consignee'))) THEN
    RAISE EXCEPTION 'Annulation impossible : le bon de livraison est déjà signé par le destinataire'; END IF;
  FOR d IN SELECT x.*, l.product_id, l.qty_litres FROM logistics_load_deliveries x JOIN logistics_trip_loads l ON l.id = x.load_id
            WHERE x.trip_id = _trip AND l.destination_type = 'client' AND l.client_id = _client ORDER BY x.delivered_at, x.id FOR UPDATE OF x LOOP
    SELECT jsonb_agg(to_jsonb(c)) INTO cons FROM b2b_consumptions c WHERE c.delivery_id = d.id;
    INSERT INTO logistics_delivery_reversals(delivery_id,tenant_id,country_id,trip_id,load_id,client_id,product_id,qty_planned,qty_delivered,delivered_at,snapshot,consumption,reason,author_id,author_name)
    VALUES (d.id,d.tenant_id,d.country_id,d.trip_id,d.load_id,_client,d.product_id,d.qty_litres,d.qty_delivered,d.delivered_at,
      jsonb_build_object('id',d.id,'trip_id',d.trip_id,'load_id',d.load_id,'qty_delivered',d.qty_delivered,'note',d.note,'author_id',d.author_id,'delivered_at',d.delivered_at),
      cons, btrim(_reason), uid, (SELECT full_name FROM profiles WHERE user_id = uid));
    PERFORM set_config('lumatek.site_delivery_reverse', d.id::text, true);
    DELETE FROM b2b_consumptions WHERE delivery_id = d.id;
    DELETE FROM logistics_load_deliveries WHERE id = d.id;
    PERFORM set_config('lumatek.site_delivery_reverse', '', true);
    lines := lines || jsonb_build_object('load_id', d.load_id, 'qty_delivered', d.qty_delivered);
    n := n + 1;
  END LOOP;
  new_status := t.status;
  IF t.status = 'delivered' THEN
    UPDATE logistics_trips SET status = 'unloading', delivered_at = NULL, qty_delivered = NULL WHERE id = _trip;
    new_status := 'unloading';
  END IF;
  INSERT INTO logistics_trip_events(tenant_id,country_id,trip_id,action,from_status,to_status,reason,data,author_id)
  VALUES (t.tenant_id,t.country_id,_trip,'site_delivery_reverse',t.status,new_status,
    format('Livraison annulée sur le site %s : %s', site, btrim(_reason)),
    jsonb_build_object('destination_type','client','destination_id',_client,'lines',lines), uid);
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.logistics_site_delivery_reverse(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.logistics_site_delivery_reverse(uuid, uuid, text) TO authenticated;