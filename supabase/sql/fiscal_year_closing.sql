-- Annual close: scope is always one tenant + country, never the calendar year alone.
ALTER TABLE public.fiscal_years DROP CONSTRAINT fiscal_years_year_key;
ALTER TABLE public.fiscal_years ADD CONSTRAINT fiscal_years_scope_year_key UNIQUE NULLS NOT DISTINCT (tenant_id,country_id,year);
ALTER TABLE public.fiscal_years ADD COLUMN IF NOT EXISTS checklist jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.fiscal_years ADD COLUMN IF NOT EXISTS closing_snapshot jsonb;
CREATE INDEX IF NOT EXISTS fiscal_years_country_idx ON public.fiscal_years(country_id);

CREATE OR REPLACE FUNCTION public.fiscal_year_counts_internal(_tenant uuid,_country uuid,_year integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d0 date := make_date(_year,1,1); d1 date := make_date(_year,12,31); tz text; c jsonb := '{}'::jsonb; missing jsonb;
BEGIN
  SELECT coalesce(timezone,'Africa/Porto-Novo') INTO tz FROM countries WHERE id=_country;
  tz := coalesce(tz,'Africa/Porto-Novo');
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name) ORDER BY s.name),'[]'::jsonb) INTO missing
  FROM stations s WHERE s.tenant_id=_tenant AND s.country_id=_country AND s.status='active'
  AND NOT EXISTS(SELECT 1 FROM index_entries e WHERE e.station_id=s.id AND e.tenant_id=_tenant AND e.country_id=_country AND e.entry_date BETWEEN d0 AND d1);
  c := c || jsonb_build_object(
    '1',(SELECT count(*) FROM index_entries WHERE tenant_id=_tenant AND country_id=_country AND entry_date BETWEEN d0 AND d1 AND status='rejete'),
    '2',(SELECT count(*) FROM index_entries WHERE tenant_id=_tenant AND country_id=_country AND entry_date BETWEEN d0 AND d1 AND status='pre_enregistre'),
    '3',(SELECT count(*) FROM (SELECT s.id,min(e.entry_date) AS first_day FROM stations s JOIN index_entries e ON e.station_id=s.id AND e.tenant_id=_tenant AND e.country_id=_country AND e.entry_date BETWEEN d0 AND d1 WHERE s.tenant_id=_tenant AND s.country_id=_country AND s.status='active' GROUP BY s.id) a CROSS JOIN LATERAL generate_series(a.first_day::timestamp,d1::timestamp,interval '1 day') g(day) WHERE NOT EXISTS(SELECT 1 FROM index_entries e WHERE e.station_id=a.id AND e.entry_date=g.day::date AND e.tenant_id=_tenant AND e.country_id=_country)),
    '4',(SELECT count(*) FROM daily_closures WHERE tenant_id=_tenant AND country_id=_country AND closure_date BETWEEN d0 AND d1 AND status<>'validated'),
    '5',jsonb_array_length(missing),
    '6',(SELECT count(*) FROM stock_movements WHERE tenant_id=_tenant AND country_id=_country AND (movement_date AT TIME ZONE tz)::date BETWEEN d0 AND d1 AND status='pending'),
    '8',0,
    '9',(SELECT count(*) FROM tanks t JOIN stations s ON s.id=t.station_id WHERE t.tenant_id=_tenant AND t.country_id=_country AND t.status='active' AND s.status='active' AND EXISTS(SELECT 1 FROM index_entries e WHERE e.station_id=s.id AND e.tenant_id=_tenant AND e.country_id=_country AND e.entry_date BETWEEN d0 AND d1) AND NOT EXISTS(SELECT 1 FROM index_tank_readings r JOIN index_entries e ON e.id=r.entry_id WHERE r.tank_id=t.id AND r.tenant_id=_tenant AND r.country_id=_country AND r.entry_date=d1 AND r.jauge IS NOT NULL AND e.status='valide')),
    '10',(SELECT count(*) FROM logistics_trips WHERE tenant_id=_tenant AND country_id=_country AND coalesce((planned_departure AT TIME ZONE tz)::date,(created_at AT TIME ZONE tz)::date)<=d1 AND status IN ('arrived','unloading')),
    '11',(SELECT count(*) FROM supply_requests WHERE tenant_id=_tenant AND country_id=_country AND coalesce(needed_date,(created_at AT TIME ZONE tz)::date)<=d1 AND status NOT IN ('received','cancelled','rejected')),
    '12',(SELECT count(*) FROM depot_lifting_orders WHERE tenant_id=_tenant AND country_id=_country AND planned_date<=d1 AND status='established'),
    '13',(SELECT count(*) FROM logistics_delivery_notes n JOIN logistics_trips t ON t.id=n.trip_id WHERE n.tenant_id=_tenant AND n.country_id=_country AND coalesce((t.loaded_at AT TIME ZONE tz)::date,(t.planned_departure AT TIME ZONE tz)::date,(n.created_at AT TIME ZONE tz)::date) BETWEEN d0 AND d1 AND t.status<>'cancelled' AND n.superseded_at IS NULL AND NOT EXISTS(SELECT 1 FROM logistics_delivery_note_signatures sig WHERE sig.note_id=n.id AND sig.role='consignee')),
    '15',(SELECT count(*) FROM logistics_documents WHERE tenant_id=_tenant AND country_id=_country AND expires_on<d1),
    '16',(SELECT count(*) FROM b2b_consumptions c WHERE tenant_id=_tenant AND country_id=_country AND consumed_on BETWEEN d0 AND d1 AND NOT EXISTS(SELECT 1 FROM b2b_invoice_lines l WHERE l.consumption_id=c.id)),
    '17',(SELECT count(*) FROM b2b_credit_alerts WHERE tenant_id=_tenant AND country_id=_country AND (created_at AT TIME ZONE tz)::date<=d1),
    '18',(SELECT count(*) FROM b2b_customer_orders WHERE tenant_id=_tenant AND country_id=_country AND order_date<=d1 AND status='active'),
    '19',(SELECT count(*) FROM b2b_customer_proformas WHERE tenant_id=_tenant AND country_id=_country AND issue_date<=d1 AND status IN ('draft','issued','accepted') AND customer_order_id IS NULL),
    '20',(SELECT count(*) FROM fuel_card_alerts WHERE tenant_id=_tenant AND country_id=_country AND (created_at AT TIME ZONE tz)::date BETWEEN d0 AND d1),
    '21',(SELECT count(*) FROM perequation_entries WHERE tenant_id=_tenant AND country_id=_country AND delivery_date<=d1 AND status='pending'),
    '22',(SELECT count(*) FROM reconciliations WHERE tenant_id=_tenant AND country_id=_country AND recon_date BETWEEN d0 AND d1 AND workflow<>'validated'),
    '23',(SELECT count(*) FROM fraud_alerts WHERE tenant_id=_tenant AND country_id=_country AND alert_date<=d1 AND workflow<>'closed'),
    '24',(SELECT count(*) FROM workflow_requests WHERE tenant_id=_tenant AND country_id=_country AND (created_at AT TIME ZONE tz)::date<=d1 AND status IN ('submitted','escalated')),
    '25',(SELECT CASE WHEN EXISTS(SELECT 1 FROM fiscal_years WHERE tenant_id=_tenant AND country_id=_country AND year=_year+1 AND status='open') THEN 0 ELSE 1 END),
    '26',(SELECT CASE WHEN EXISTS(SELECT 1 FROM price_structures WHERE tenant_id=_tenant AND country_id=_country AND is_active AND effective_date<=d1 AND super_price>0 AND gasoil_price>0) THEN 0 ELSE 1 END),
    '27',(SELECT CASE WHEN EXISTS(SELECT 1 FROM licenses WHERE tenant_id=_tenant AND status='active' AND start_date<=d1 AND expiration_date>=d1) THEN 0 ELSE 1 END),
    '28',(SELECT count(*) FROM maintenance_work_orders WHERE tenant_id=_tenant AND country_id=_country AND (opened_at AT TIME ZONE tz)::date<=d1 AND status IN ('open','in_progress'))+(SELECT count(*) FROM hse_inspections WHERE tenant_id=_tenant AND country_id=_country AND inspected_on<=d1 AND status<>'validated')+(SELECT count(*) FROM hse_nonconformities WHERE tenant_id=_tenant AND country_id=_country AND (created_at AT TIME ZONE tz)::date<=d1 AND status<>'closed'),
    '29',0);
  SELECT c || jsonb_build_object('7',count(*)) INTO c FROM (
    SELECT m.tank_id,m.depot_id,m.product_id,sum(CASE WHEN m.movement_type IN ('initial','entry','transfer_in','adjustment_in') THEN m.quantity WHEN m.movement_type IN ('exit','sale','transfer_out','adjustment_out') THEN -m.quantity ELSE 0 END) AS balance, max(t.capacity_liters) AS capacity
    FROM stock_movements m LEFT JOIN tanks t ON t.id=m.tank_id WHERE m.tenant_id=_tenant AND m.country_id=_country AND m.status='validated' AND (m.movement_date AT TIME ZONE tz)::date<=d1 GROUP BY m.tank_id,m.depot_id,m.product_id
  ) b WHERE balance<0 OR balance>capacity;
  SELECT c || jsonb_build_object('14',count(*)) INTO c FROM (
    SELECT 'station:'||r.load_id::text AS k FROM logistics_discharge_reversals r JOIN logistics_trips t ON t.id=r.trip_id WHERE r.tenant_id=_tenant AND r.country_id=_country AND (r.created_at AT TIME ZONE tz)::date<=d1 AND t.status<>'cancelled' AND NOT EXISTS(SELECT 1 FROM logistics_discharges d WHERE d.load_id=r.load_id AND (d.created_at AT TIME ZONE tz)::date<=d1)
    UNION SELECT 'client:'||r.load_id::text FROM logistics_delivery_reversals r JOIN logistics_trips t ON t.id=r.trip_id WHERE r.tenant_id=_tenant AND r.country_id=_country AND (r.created_at AT TIME ZONE tz)::date<=d1 AND t.status<>'cancelled' AND NOT EXISTS(SELECT 1 FROM logistics_load_deliveries d WHERE d.load_id=r.load_id AND (d.delivered_at AT TIME ZONE tz)::date<=d1)
  ) pending;
  RETURN jsonb_build_object('counts',c,'stations_without_entries',missing,'documents_due_soon',(SELECT count(*) FROM logistics_documents WHERE tenant_id=_tenant AND country_id=_country AND expires_on BETWEEN d1 AND d1+30),'evaluated_at',now(),'year_end',d1,'end_reached',(now() AT TIME ZONE tz)::date>d1);
END $$;
REVOKE ALL ON FUNCTION public.fiscal_year_counts_internal(uuid,uuid,integer) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.fiscal_year_checklist(_id uuid,_tenant uuid,_country uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE fy fiscal_years;
BEGIN
  IF auth.uid() IS NULL OR NOT has_permission(auth.uid(),'fiscal_years.view') OR NOT can_access_tenant_country(auth.uid(),_tenant,_country) THEN RAISE EXCEPTION 'Accès à la checklist non autorisé'; END IF;
  SELECT * INTO fy FROM fiscal_years WHERE id=_id AND tenant_id=_tenant AND country_id=_country;
  IF NOT FOUND THEN RAISE EXCEPTION 'Exercice introuvable dans cette société et ce pays'; END IF;
  RETURN jsonb_build_object('fiscal_id',fy.id,'tenant_id',fy.tenant_id,'country_id',fy.country_id,'year',fy.year,'status',fy.status,'checklist',fy.checklist,'summary',CASE WHEN fy.status='closed' THEN fy.closing_snapshot->'summary' ELSE fiscal_year_counts_internal(_tenant,_country,fy.year) END,'archived',fy.status='closed');
END $$;
REVOKE ALL ON FUNCTION public.fiscal_year_checklist(uuid,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fiscal_year_checklist(uuid,uuid,uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.fiscal_year_ready_internal(_summary jsonb,_checklist jsonb)
RETURNS void LANGUAGE plpgsql SET search_path=public AS $$
DECLARE i int; s jsonb;
BEGIN
  IF coalesce((_summary->>'end_reached')::boolean,false)=false THEN RAISE EXCEPTION 'La clôture annuelle est possible après le 31 décembre'; END IF;
  FOR i IN 1..15 LOOP
    IF _checklist->'checked'->i::text IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Confirmez le point % de la checklist',i; END IF;
    IF i NOT IN (5,8) AND coalesce((_summary->'counts'->>i::text)::bigint,0)>0 THEN RAISE EXCEPTION 'Le point % présente encore des anomalies à corriger',i; END IF;
  END LOOP;
  FOR s IN SELECT value FROM jsonb_array_elements(_summary->'stations_without_entries') LOOP
    IF length(btrim(coalesce(_checklist->'notes'->>('station_'||(s->>'id')),'')))<10 THEN RAISE EXCEPTION 'Justifiez la station sans saisie : %',s->>'name'; END IF;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.fiscal_year_ready_internal(jsonb,jsonb) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.fiscal_year_record_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.tenant_id IS NULL OR NEW.country_id IS NULL OR NEW.year NOT BETWEEN 2000 AND 2100 THEN RAISE EXCEPTION 'Société, pays et année valides obligatoires'; END IF;
  IF TG_OP='UPDATE' THEN
    IF (NEW.tenant_id,NEW.country_id,NEW.year,NEW.created_by) IS DISTINCT FROM (OLD.tenant_id,OLD.country_id,OLD.year,OLD.created_by) THEN RAISE EXCEPTION 'Le périmètre de l''exercice est immuable'; END IF;
    IF NEW.status IS DISTINCT FROM OLD.status OR NEW.checklist IS DISTINCT FROM OLD.checklist OR NEW.closing_snapshot IS DISTINCT FROM OLD.closing_snapshot OR NEW.closed_at IS DISTINCT FROM OLD.closed_at THEN
      IF current_setting('lumatek.fiscal_action',true) IS DISTINCT FROM NEW.id::text THEN RAISE EXCEPTION 'Utilisez la checklist pour clôturer ou réouvrir l''exercice'; END IF;
    END IF;
  ELSIF NEW.status<>'open' OR NEW.checklist<>'{}'::jsonb OR NEW.closing_snapshot IS NOT NULL OR NEW.closed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Un nouvel exercice doit être ouvert, sans clôture préremplie';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER zz_fiscal_record_guard BEFORE INSERT OR UPDATE ON public.fiscal_years FOR EACH ROW EXECUTE FUNCTION public.fiscal_year_record_guard();
REVOKE ALL ON FUNCTION public.fiscal_year_record_guard() FROM PUBLIC,anon,authenticated;
DROP POLICY "Admins can insert fiscal years" ON public.fiscal_years;
DROP POLICY "Admins can update fiscal years" ON public.fiscal_years;
CREATE POLICY "Permission create fiscal year" ON public.fiscal_years FOR INSERT TO authenticated WITH CHECK (has_permission((select auth.uid()),'fiscal_years.create'));
CREATE POLICY "Permission edit fiscal year" ON public.fiscal_years FOR UPDATE TO authenticated USING (has_permission((select auth.uid()),'fiscal_years.edit')) WITH CHECK (has_permission((select auth.uid()),'fiscal_years.edit'));

CREATE OR REPLACE FUNCTION public.fiscal_year_dossier_internal(_tenant uuid,_country uuid,_year integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d0 date:=make_date(_year,1,1); d1 date:=make_date(_year,12,31); tz text; result jsonb;
BEGIN
  SELECT coalesce(timezone,'Africa/Porto-Novo') INTO tz FROM countries WHERE id=_country;
  tz:=coalesce(tz,'Africa/Porto-Novo');
  SELECT jsonb_build_object(
    'stocks',coalesce((SELECT jsonb_agg(to_jsonb(b)) FROM (
      SELECT m.location_type,m.station_id,m.depot_id,m.tank_id,m.product_id,max(s.name) AS station,max(t.name) AS tank,
        sum(CASE WHEN m.movement_type IN ('initial','entry','transfer_in','adjustment_in') THEN m.quantity WHEN m.movement_type IN ('exit','sale','transfer_out','adjustment_out') THEN -m.quantity ELSE 0 END) AS theoretical_end
      FROM stock_movements m LEFT JOIN stations s ON s.id=m.station_id LEFT JOIN tanks t ON t.id=m.tank_id
      WHERE m.tenant_id=_tenant AND m.country_id=_country AND m.status='validated' AND (m.movement_date AT TIME ZONE tz)::date<=d1
      GROUP BY m.location_type,m.station_id,m.depot_id,m.tank_id,m.product_id) b),'[]'::jsonb),
    'meter_readings',coalesce((SELECT jsonb_agg(to_jsonb(b)) FROM (
      SELECT DISTINCT ON (p.pump_id) p.pump_id,p.tank_id,p.station_id,s.name AS station,(SELECT pu.name FROM pumps pu WHERE pu.id=p.pump_id) AS pump,p.product_type,p.entry_date,p.index_arrivee AS next_start_reading
      FROM pump_index_entries p JOIN index_entries e ON e.id=p.entry_id JOIN stations s ON s.id=p.station_id
      WHERE p.tenant_id=_tenant AND p.country_id=_country AND p.entry_date<=d1 AND e.status='valide' ORDER BY p.pump_id,p.entry_date DESC,p.id DESC) b),'[]'::jsonb),
    'tank_readings',coalesce((SELECT jsonb_agg(to_jsonb(b)) FROM (
      SELECT DISTINCT ON (r.tank_id) r.tank_id,r.station_id,s.name AS station,(SELECT tk.name FROM tanks tk WHERE tk.id=r.tank_id) AS tank,r.product_type,r.entry_date,r.jauge AS physical_end,r.stock_cloture AS theoretical_end
      FROM index_tank_readings r JOIN index_entries e ON e.id=r.entry_id JOIN stations s ON s.id=r.station_id
      WHERE r.tenant_id=_tenant AND r.country_id=_country AND r.entry_date<=d1 AND e.status='valide' ORDER BY r.tank_id,r.entry_date DESC,r.id DESC) b),'[]'::jsonb),
    'pending_entries',coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id,'station',s.name,'entry_date',e.entry_date,'status',e.status)) FROM index_entries e JOIN stations s ON s.id=e.station_id WHERE e.tenant_id=_tenant AND e.country_id=_country AND e.entry_date BETWEEN d0 AND d1 AND e.status<>'valide'),'[]'::jsonb),
    'open_trips',coalesce((SELECT jsonb_agg(jsonb_build_object('reference',reference,'status',status,'qty_loaded',qty_loaded,'planned_departure',planned_departure)) FROM logistics_trips WHERE tenant_id=_tenant AND country_id=_country AND coalesce((planned_departure AT TIME ZONE tz)::date,(created_at AT TIME ZONE tz)::date)<=d1 AND status NOT IN ('delivered','cancelled')),'[]'::jsonb),
    'customer_orders',coalesce((SELECT jsonb_agg(jsonb_build_object('reference',reference,'order_date',order_date,'status',status,'is_global',is_global)) FROM b2b_customer_orders WHERE tenant_id=_tenant AND country_id=_country AND order_date<=d1 AND status='active'),'[]'::jsonb)
  ) INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.fiscal_year_dossier_internal(uuid,uuid,integer) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.fiscal_year_dossier(_id uuid,_tenant uuid,_country uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE fy fiscal_years;
BEGIN
  IF auth.uid() IS NULL OR NOT has_permission(auth.uid(),'fiscal_years.export') OR NOT has_permission(auth.uid(),'fiscal_years.view') OR NOT can_access_tenant_country(auth.uid(),_tenant,_country) THEN RAISE EXCEPTION 'Export de clôture non autorisé'; END IF;
  SELECT * INTO fy FROM fiscal_years WHERE id=_id AND tenant_id=_tenant AND country_id=_country;
  IF NOT FOUND THEN RAISE EXCEPTION 'Exercice introuvable'; END IF;
  RETURN jsonb_build_object('report',fiscal_year_checklist(_id,_tenant,_country),'data',CASE WHEN fy.status='closed' THEN fy.closing_snapshot->'dossier' ELSE fiscal_year_dossier_internal(_tenant,_country,fy.year) END);
END $$;
REVOKE ALL ON FUNCTION public.fiscal_year_dossier(uuid,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fiscal_year_dossier(uuid,uuid,uuid) TO authenticated,service_role;
CREATE POLICY "Fiscal year permission read" ON public.fiscal_years AS RESTRICTIVE FOR SELECT TO authenticated USING (has_permission((select auth.uid()),'fiscal_years.view'));
CREATE OR REPLACE FUNCTION public.fiscal_year_action(_id uuid,_tenant uuid,_country uuid,_action text,_checklist jsonb DEFAULT '{}'::jsonb,_reason text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE fy fiscal_years; sm jsonb; key text; val jsonb; uname text;
BEGIN
  IF auth.uid() IS NULL OR NOT has_permission(auth.uid(),'fiscal_years.edit') OR NOT can_access_tenant_country(auth.uid(),_tenant,_country) OR NOT tenant_write_allowed(_tenant) THEN RAISE EXCEPTION 'Modification d''exercice non autorisée'; END IF;
  SELECT * INTO fy FROM fiscal_years WHERE id=_id AND tenant_id=_tenant AND country_id=_country FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Exercice introuvable dans cette société et ce pays'; END IF;
  IF _action NOT IN ('save','close','reopen') THEN RAISE EXCEPTION 'Action invalide'; END IF;
  IF _action IN ('save','close') THEN
    IF fy.status<>'open' THEN RAISE EXCEPTION 'Exercice déjà clôturé'; END IF;
    IF jsonb_typeof(_checklist)<>'object' OR jsonb_typeof(_checklist->'checked') IS DISTINCT FROM 'object' OR jsonb_typeof(_checklist->'notes') IS DISTINCT FROM 'object' OR length(_checklist::text)>60000 THEN RAISE EXCEPTION 'Checklist invalide'; END IF;
    FOR key,val IN SELECT * FROM jsonb_each(_checklist->'checked') LOOP
      IF key !~ '^(?:[1-9]|1[0-9]|2[0-9])$' OR jsonb_typeof(val)<>'boolean' THEN RAISE EXCEPTION 'Confirmation invalide'; END IF;
    END LOOP;
    FOR key,val IN SELECT * FROM jsonb_each(_checklist->'notes') LOOP
      IF jsonb_typeof(val)<>'string' OR length(val::text)>6000 THEN RAISE EXCEPTION 'Justification invalide'; END IF;
    END LOOP;
  ELSE
    IF fy.status<>'closed' OR length(btrim(_reason))<10 THEN RAISE EXCEPTION 'Réouverture : exercice clôturé et motif de 10 caractères minimum requis'; END IF;
  END IF;
  PERFORM set_config('lumatek.fiscal_action',fy.id::text,true);
  sm := fiscal_year_counts_internal(_tenant,_country,fy.year);
  SELECT full_name INTO uname FROM profiles WHERE user_id=auth.uid();
  IF _action='close' THEN
    PERFORM fiscal_year_ready_internal(sm,_checklist);
    UPDATE fiscal_years SET status='closed',closed_at=now(),updated_at=now(),checklist=_checklist,closing_snapshot=jsonb_build_object('summary',sm,'checklist',_checklist,'closed_by',auth.uid(),'closed_by_name',uname,'closed_at',now(),'tenant_id',_tenant,'country_id',_country,'year',fy.year,'dossier',fiscal_year_dossier_internal(_tenant,_country,fy.year)) WHERE id=fy.id;
  ELSIF _action='reopen' THEN
    UPDATE fiscal_years SET status='open',closed_at=NULL,updated_at=now(),checklist='{}'::jsonb WHERE id=fy.id;
  ELSE
    UPDATE fiscal_years SET checklist=_checklist,updated_at=now() WHERE id=fy.id;
  END IF;
  INSERT INTO audit_logs(tenant_id,country_id,user_id,user_name,action,module,entity_type,entity_id,new_value)
  VALUES(_tenant,_country,auth.uid(),uname,'fiscal_'||_action,'fiscal_years','fiscal_year',fy.id::text,jsonb_build_object('year',fy.year,'checklist',CASE WHEN _action='reopen' THEN NULL ELSE _checklist END,'reason',btrim(_reason),'previous_closing',CASE WHEN _action='reopen' THEN fy.closing_snapshot ELSE NULL END,'summary',sm));
  PERFORM set_config('lumatek.fiscal_action','',true);
  RETURN fiscal_year_checklist(fy.id,_tenant,_country);
END $$;
REVOKE ALL ON FUNCTION public.fiscal_year_action(uuid,uuid,uuid,text,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fiscal_year_action(uuid,uuid,uuid,text,jsonb,text) TO authenticated,service_role;

-- Taking a shared lock here serialises business writes with the annual close.
CREATE OR REPLACE FUNCTION public.fiscal_assert_writable_internal(_tenant uuid,_country uuid,_date date,_decision boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE st text;
BEGIN
  SELECT status INTO st FROM fiscal_years WHERE tenant_id=_tenant AND country_id=_country AND year=extract(year FROM _date)::int FOR SHARE;
  IF st='closed' AND NOT _decision THEN RAISE EXCEPTION 'L''exercice comptable % est clôturé pour cette société et ce pays. Réouvrez-le avant correction.',extract(year FROM _date)::int; END IF;
END $$;
REVOKE ALL ON FUNCTION public.fiscal_assert_writable_internal(uuid,uuid,date,boolean) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.check_fiscal_year_open()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE rw jsonb; oldrw jsonb; dt date; od date; tz text; decision boolean := false; parent_row index_entries;
BEGIN
  rw := CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  IF TG_OP='UPDATE' THEN oldrw:=to_jsonb(OLD); END IF;
  SELECT coalesce(timezone,'Africa/Porto-Novo') INTO tz FROM countries WHERE id=(rw->>'country_id')::uuid;
  tz:=coalesce(tz,'Africa/Porto-Novo');
  CASE TG_TABLE_NAME
    WHEN 'index_entries' THEN
      dt:=(rw->>'entry_date')::date; od:=(oldrw->>'entry_date')::date;
      decision:= TG_OP='UPDATE' AND current_setting('lumatek.index_validate',true)='on' AND has_permission(auth.uid(),'index_entries.validate')
        AND (rw-ARRAY['status','validated_by','validated_by_name','validated_at','validation_comment','sync_warnings','rejected_by','rejected_by_name','rejected_at','rejection_reason','closure_id','updated_at']) = (oldrw-ARRAY['status','validated_by','validated_by_name','validated_at','validation_comment','sync_warnings','rejected_by','rejected_by_name','rejected_at','rejection_reason','closure_id','updated_at']);
    WHEN 'pump_index_entries','index_tank_readings' THEN
      SELECT * INTO parent_row FROM index_entries WHERE id=(rw->>'entry_id')::uuid;
      rw:=rw||jsonb_build_object('tenant_id',parent_row.tenant_id,'country_id',parent_row.country_id); dt:=parent_row.entry_date; od:=(oldrw->>'entry_date')::date;
    WHEN 'daily_closures' THEN decision:=current_setting('lumatek.index_validate',true)='on' AND has_permission(auth.uid(),'index_entries.validate'); dt:=(rw->>'closure_date')::date; od:=(oldrw->>'closure_date')::date;
    WHEN 'stock_movements' THEN decision:=current_setting('lumatek.index_validate',true)='on' AND has_permission(auth.uid(),'index_entries.validate'); dt:=((rw->>'movement_date')::timestamptz AT TIME ZONE tz)::date; od:=((oldrw->>'movement_date')::timestamptz AT TIME ZONE tz)::date;
    WHEN 'account_closings' THEN dt:=(rw->>'control_date')::date; od:=(oldrw->>'control_date')::date;
    WHEN 'logistics_discharges' THEN dt:=coalesce((rw->>'discharge_date')::date,((rw->>'created_at')::timestamptz AT TIME ZONE tz)::date); od:=coalesce((oldrw->>'discharge_date')::date,((oldrw->>'created_at')::timestamptz AT TIME ZONE tz)::date);
    ELSE RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
  END CASE;
  -- Parent/child data must not be moved out of a closed year to bypass its lock.
  IF TG_OP='UPDATE' THEN
    PERFORM fiscal_assert_writable_internal((oldrw->>'tenant_id')::uuid,(oldrw->>'country_id')::uuid,od,decision);
  END IF;
  PERFORM fiscal_assert_writable_internal((rw->>'tenant_id')::uuid,(rw->>'country_id')::uuid,dt,decision);
  RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
REVOKE ALL ON FUNCTION public.check_fiscal_year_open() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER fiscal_closed_delete BEFORE DELETE ON public.index_entries FOR EACH ROW EXECUTE FUNCTION public.check_fiscal_year_open();
CREATE TRIGGER fiscal_closed_delete BEFORE DELETE ON public.pump_index_entries FOR EACH ROW EXECUTE FUNCTION public.check_fiscal_year_open();
CREATE TRIGGER fiscal_closed_delete BEFORE DELETE ON public.index_tank_readings FOR EACH ROW EXECUTE FUNCTION public.check_fiscal_year_open();
CREATE TRIGGER zz_fiscal_closed BEFORE INSERT OR UPDATE OR DELETE ON public.stock_movements FOR EACH ROW EXECUTE FUNCTION public.check_fiscal_year_open();
CREATE TRIGGER zz_fiscal_closed BEFORE INSERT OR UPDATE OR DELETE ON public.daily_closures FOR EACH ROW EXECUTE FUNCTION public.check_fiscal_year_open();
CREATE TRIGGER zz_fiscal_closed BEFORE INSERT OR UPDATE OR DELETE ON public.account_closings FOR EACH ROW EXECUTE FUNCTION public.check_fiscal_year_open();
CREATE TRIGGER zz_fiscal_closed BEFORE INSERT OR UPDATE OR DELETE ON public.logistics_discharges FOR EACH ROW EXECUTE FUNCTION public.check_fiscal_year_open();

-- Year status only (no checklist or closing data) for every user of the scope, e.g. the daily entry banner.
CREATE OR REPLACE FUNCTION public.fiscal_year_statuses(_tenant uuid,_country uuid)
RETURNS TABLE(year integer,status text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT f.year,f.status FROM fiscal_years f
  WHERE f.tenant_id=_tenant AND f.country_id=_country AND auth.uid() IS NOT NULL AND can_access_tenant_country(auth.uid(),_tenant,_country);
$$;
REVOKE ALL ON FUNCTION public.fiscal_year_statuses(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fiscal_year_statuses(uuid,uuid) TO authenticated,service_role;
