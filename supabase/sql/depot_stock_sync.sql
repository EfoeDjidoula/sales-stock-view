-- Depot stock is acquired/authorized fuel, not station physical reception.
ALTER TABLE public.stock_movements ADD COLUMN source_kind text, ADD COLUMN source_id uuid;
CREATE INDEX stock_movements_source_idx ON public.stock_movements(source_kind,source_id,product_id,depot_id) WHERE source_id IS NOT NULL;
CREATE POLICY "Station scope read" ON public.stock_movements AS RESTRICTIVE FOR SELECT TO authenticated USING (public.station_in_my_scope(station_id));
CREATE OR REPLACE FUNCTION public.stock_movement_before()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  uid uuid := auth.uid();
  is_validator boolean := public.is_platform_admin(uid) OR public.has_permission(uid, 'stock.validate') OR EXISTS (SELECT 1 FROM public.workflow_requests w WHERE w.id::text = nullif(current_setting('lumatek.workflow_exec', true),'') AND w.status = 'approved' AND w.executed_at IS NULL);
  via_index boolean := current_setting('lumatek.index_validate', true) = 'on';
  via_depot boolean := coalesce(current_setting('lumatek.depot_stock_sync', true),'') = 'on' AND (auth.uid() IS NULL OR pg_trigger_depth() > 1);
  gauge_checked boolean := current_setting('lumatek.discharge_gauge', true) = 'on';
  loc uuid; avail numeric; tk record; entry_id uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Le registre des mouvements de stock est immuable'; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status <> 'pending' OR NEW.status NOT IN ('validated','rejected') THEN RAISE EXCEPTION 'Le registre des mouvements de stock est immuable'; END IF;
    IF NOT is_validator THEN RAISE EXCEPTION 'Validation réservée aux utilisateurs autorisés (stock.validate)'; END IF;
    IF (to_jsonb(NEW) - ARRAY['status','validated_by','validated_at','validation_note'])
       IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['status','validated_by','validated_at','validation_note']) THEN
      RAISE EXCEPTION 'Seul le statut de validation peut être modifié';
    END IF;
    NEW.validated_by := uid; NEW.validated_at := now();
    IF NEW.status = 'validated' AND NEW.movement_type IN ('exit','sale','transfer_out','adjustment_out') THEN
      loc := CASE WHEN NEW.location_type = 'station' THEN NEW.station_id ELSE NEW.depot_id END;
      avail := public.stock_theoretical(NEW.location_type, loc, NEW.tank_id, NEW.product_id);
      IF NEW.quantity > avail THEN RAISE EXCEPTION 'Stock insuffisant : % L disponibles', avail; END IF;
    END IF;
    RETURN NEW;
  END IF;
  SELECT NULL::uuid AS station_id, NULL::uuid AS product_id, NULL::numeric AS capacity_liters INTO tk;
  IF (NEW.source_kind IS NOT NULL OR NEW.source_id IS NOT NULL) AND NOT via_depot THEN RAISE EXCEPTION 'Source automatique réservée au serveur'; END IF;
  IF NEW.location_type = 'station' AND NOT public.station_in_my_scope(NEW.station_id) THEN RAISE EXCEPTION 'Station non autorisée'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.petroleum_products WHERE id=NEW.product_id AND tenant_id=NEW.tenant_id AND country_id=NEW.country_id)
    OR (NEW.location_type='station' AND NOT EXISTS (SELECT 1 FROM public.stations WHERE id=NEW.station_id AND tenant_id=NEW.tenant_id AND country_id=NEW.country_id))
    OR (NEW.location_type='depot' AND NOT EXISTS (SELECT 1 FROM public.depots WHERE id=NEW.depot_id AND tenant_id=NEW.tenant_id AND country_id=NEW.country_id))
  THEN RAISE EXCEPTION 'Emplacement ou produit hors périmètre'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('stock:'||NEW.tenant_id::text||NEW.country_id::text||coalesce(NEW.tank_id,NEW.station_id,NEW.depot_id)::text||NEW.product_id::text));
  NEW.requested_by := uid;
  NEW.requested_by_name := (SELECT full_name FROM public.profiles WHERE user_id = uid);
  NEW.created_at := now();
  IF NEW.movement_type IN ('adjustment_in','adjustment_out','inventory') AND COALESCE(btrim(NEW.reason), '') = '' THEN
    RAISE EXCEPTION 'Un motif est obligatoire pour un ajustement ou un inventaire';
  END IF;
  IF NEW.movement_type = 'inventory' AND NEW.physical_level IS NULL THEN
    RAISE EXCEPTION 'Le niveau physique mesuré est obligatoire pour un inventaire';
  END IF;
  IF NEW.quantity < 0 OR (NEW.movement_type NOT IN ('inventory','initial') AND NEW.quantity = 0) THEN
    RAISE EXCEPTION 'La quantité doit être positive ; 0 L est autorisé pour un stock initial ou un inventaire';
  END IF;
  IF NEW.movement_date > now() THEN RAISE EXCEPTION 'La date du mouvement ne peut pas être dans le futur'; END IF;
  IF NEW.tank_id IS NOT NULL THEN
    SELECT station_id, product_id, capacity_liters INTO tk FROM public.tanks WHERE id = NEW.tank_id;
    IF NEW.location_type <> 'station' OR tk.station_id IS DISTINCT FROM NEW.station_id THEN
      RAISE EXCEPTION 'La cuve n''appartient pas à cette station';
    END IF;
    IF tk.product_id IS NOT NULL AND tk.product_id <> NEW.product_id THEN
      RAISE EXCEPTION 'Le produit ne correspond pas au produit de la cuve';
    END IF;
  END IF;
  IF via_index AND NEW.tank_id IS NOT NULL AND NEW.movement_type IN ('sale','inventory') AND NEW.reference LIKE 'IDX-%' THEN
    SELECT e.id INTO entry_id FROM public.index_entries e
    JOIN public.index_tank_readings r ON r.entry_id = e.id
    WHERE r.tank_id = NEW.tank_id
      AND 'IDX-' || to_char(e.entry_date, 'YYYYMMDD') || '-' || left(e.id::text, 8) = NEW.reference
    LIMIT 1;
    IF entry_id IS NOT NULL THEN PERFORM public.initialize_tank_opening(entry_id, NEW.tank_id); END IF;
  END IF;
  loc := CASE WHEN NEW.location_type = 'station' THEN NEW.station_id ELSE NEW.depot_id END;
  avail := CASE WHEN via_index OR via_depot
    THEN public.stock_balance_internal(NEW.location_type, loc, NEW.tank_id, NEW.product_id)
    ELSE public.stock_theoretical(NEW.location_type, loc, NEW.tank_id, NEW.product_id) END;
  IF NEW.movement_type = 'inventory' THEN NEW.theoretical_at_count := avail; NEW.quantity := 0; END IF;
  IF NEW.movement_type IN ('adjustment_in','adjustment_out','inventory') THEN
    NEW.status := CASE WHEN is_validator OR via_depot THEN 'validated' ELSE 'pending' END;
  ELSIF NEW.movement_type = 'initial' THEN
    IF EXISTS (SELECT 1 FROM public.stock_movements WHERE movement_type = 'initial' AND status <> 'rejected'
               AND product_id = NEW.product_id AND tank_id IS NOT DISTINCT FROM NEW.tank_id
               AND station_id IS NOT DISTINCT FROM NEW.station_id AND depot_id IS NOT DISTINCT FROM NEW.depot_id) THEN
      RAISE EXCEPTION 'Un stock initial existe déjà : utilisez un ajustement';
    END IF;
    NEW.status := CASE WHEN is_validator OR via_index THEN 'validated' ELSE 'pending' END;
  ELSE
    NEW.status := 'validated';
  END IF;
  IF NEW.status = 'validated' THEN
    NEW.validated_by := uid; NEW.validated_at := now();
    IF NEW.movement_type IN ('exit','sale','transfer_out','adjustment_out') AND NEW.quantity > avail THEN
      RAISE EXCEPTION 'Stock insuffisant : % L disponibles', avail;
    END IF;
    IF NEW.movement_type = 'initial' AND tk.capacity_liters IS NOT NULL AND NEW.quantity > tk.capacity_liters THEN
      RAISE EXCEPTION 'Capacité de la cuve dépassée (% L)', tk.capacity_liters;
    ELSIF NEW.movement_type IN ('entry','transfer_in','adjustment_in') AND tk.capacity_liters IS NOT NULL
       AND NOT (gauge_checked AND NEW.movement_type = 'entry')
       AND avail + NEW.quantity > tk.capacity_liters THEN
      RAISE EXCEPTION 'Capacité de la cuve dépassée (% L)', tk.capacity_liters;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;


CREATE OR REPLACE FUNCTION public.depot_stock_sync_internal(_kind text,_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r record; delta numeric; oldflag text:=current_setting('lumatek.depot_stock_sync',true);
BEGIN
  IF _kind NOT IN ('depot_purchase','depot_lifting') THEN RAISE EXCEPTION 'Source invalide'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('depot_stock:'||_kind||_id::text));
  PERFORM set_config('lumatek.depot_stock_sync','on',true);
  FOR r IN
    WITH desired AS (
      SELECT o.tenant_id,o.country_id,f.depot_id,l.product_id,sum(l.qty_litres) qty,
             o.number ref,least(o.issue_date::timestamp AT TIME ZONE 'UTC' + interval '12 hours',now()) dt
      FROM depot_purchase_orders o JOIN depot_proformas f ON f.id=o.proforma_id JOIN depot_proforma_lines l ON l.proforma_id=f.id
      WHERE _kind='depot_purchase' AND o.id=_id AND o.payment_status IN ('pret_credit','paiement_direct') AND f.depot_id IS NOT NULL
      GROUP BY o.tenant_id,o.country_id,f.depot_id,l.product_id,o.number,o.issue_date
      UNION ALL
      SELECT b.tenant_id,b.country_id,b.depot_id,l.product_id,-sum(l.qty_litres),b.number,
             least(b.planned_date::timestamp AT TIME ZONE 'UTC' + interval '12 hours',now())
      FROM depot_lifting_orders b JOIN depot_lifting_lines l ON l.lifting_id=b.id
      WHERE _kind='depot_lifting' AND b.id=_id AND b.status='signed'
      GROUP BY b.tenant_id,b.country_id,b.depot_id,l.product_id,b.number,b.planned_date
    ), booked AS (
      SELECT tenant_id,country_id,depot_id,product_id,
        sum(CASE WHEN movement_type IN ('entry','adjustment_in') THEN quantity ELSE -quantity END) qty,
        max(reference) ref
      FROM stock_movements WHERE source_kind=_kind AND source_id=_id AND status='validated'
      GROUP BY tenant_id,country_id,depot_id,product_id
    )
    SELECT coalesce(d.tenant_id,b.tenant_id) tenant_id,coalesce(d.country_id,b.country_id) country_id,
      coalesce(d.depot_id,b.depot_id) depot_id,coalesce(d.product_id,b.product_id) product_id,
      coalesce(d.qty,0)-coalesce(b.qty,0) delta,coalesce(d.ref,b.ref) ref,
      CASE WHEN b.ref IS NULL THEN d.dt ELSE now() END dt
    FROM desired d FULL JOIN booked b USING(tenant_id,country_id,depot_id,product_id)
  LOOP
    delta:=r.delta;
    IF delta=0 THEN CONTINUE; END IF;
    IF NOT EXISTS(SELECT 1 FROM depots WHERE id=r.depot_id AND tenant_id=r.tenant_id AND country_id=r.country_id)
       OR NOT EXISTS(SELECT 1 FROM petroleum_products WHERE id=r.product_id AND tenant_id=r.tenant_id AND country_id=r.country_id)
    THEN RAISE EXCEPTION 'Source stock hors périmètre'; END IF;
    INSERT INTO stock_movements(tenant_id,country_id,location_type,depot_id,product_id,movement_type,quantity,reason,reference,movement_date,source_kind,source_id)
    VALUES(r.tenant_id,r.country_id,'depot',r.depot_id,r.product_id,CASE WHEN delta>0 THEN 'entry' ELSE 'exit' END,abs(delta),
      CASE WHEN _kind='depot_purchase' THEN 'Achat dépôt autorisé / régularisation BC' ELSE 'Enlèvement dépôt signé / annulation BE' END,
      r.ref,coalesce(r.dt,now()),_kind,_id);
  END LOOP;
  PERFORM set_config('lumatek.depot_stock_sync',coalesce(oldflag,''),true);
END $$;
REVOKE ALL ON FUNCTION public.depot_stock_sync_internal(text,uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.depot_stock_source_after() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE oid uuid; fid uuid;
BEGIN
  IF TG_TABLE_NAME='depot_purchase_orders' THEN
    PERFORM depot_stock_sync_internal('depot_purchase',CASE WHEN TG_OP='DELETE' THEN OLD.id ELSE NEW.id END);
  ELSIF TG_TABLE_NAME='depot_lifting_orders' THEN
    PERFORM depot_stock_sync_internal('depot_lifting',CASE WHEN TG_OP='DELETE' THEN OLD.id ELSE NEW.id END);
  ELSE
    IF TG_TABLE_NAME='depot_proformas' THEN fid:=NEW.id;
    ELSE fid:=CASE WHEN TG_OP='DELETE' THEN OLD.proforma_id ELSE NEW.proforma_id END; END IF;
    FOR oid IN SELECT id FROM depot_purchase_orders WHERE proforma_id=fid LOOP
      PERFORM depot_stock_sync_internal('depot_purchase',oid);
    END LOOP;
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.depot_stock_source_after() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER depot_po_stock_after AFTER INSERT OR UPDATE OR DELETE ON public.depot_purchase_orders FOR EACH ROW EXECUTE FUNCTION public.depot_stock_source_after();
CREATE TRIGGER depot_line_stock_after AFTER INSERT OR DELETE OR UPDATE OF qty_litres,product_id ON public.depot_proforma_lines FOR EACH ROW EXECUTE FUNCTION public.depot_stock_source_after();
CREATE TRIGGER depot_pf_stock_after AFTER UPDATE OF depot_id ON public.depot_proformas FOR EACH ROW EXECUTE FUNCTION public.depot_stock_source_after();
CREATE TRIGGER depot_be_stock_after AFTER UPDATE OF status ON public.depot_lifting_orders FOR EACH ROW EXECUTE FUNCTION public.depot_stock_source_after();

-- Backfill entries before exits. Never mutate previously posted movements.
DO $$ DECLARE r record; n bigint; BEGIN
  FOR r IN SELECT id FROM depot_purchase_orders ORDER BY issue_date,created_at LOOP PERFORM depot_stock_sync_internal('depot_purchase',r.id); END LOOP;
  FOR r IN SELECT id FROM depot_lifting_orders WHERE status='signed' ORDER BY planned_date,created_at LOOP PERFORM depot_stock_sync_internal('depot_lifting',r.id); END LOOP;
  SELECT count(*) INTO n FROM stock_movements;
  FOR r IN SELECT id FROM depot_purchase_orders LOOP PERFORM depot_stock_sync_internal('depot_purchase',r.id); END LOOP;
  FOR r IN SELECT id FROM depot_lifting_orders LOOP PERFORM depot_stock_sync_internal('depot_lifting',r.id); END LOOP;
  IF n<>(SELECT count(*) FROM stock_movements) THEN RAISE EXCEPTION 'Stock sync idempotence failed'; END IF;
END $$;
