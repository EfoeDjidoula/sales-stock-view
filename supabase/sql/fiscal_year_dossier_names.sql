-- Closing file: name the pump and the tank of each carried-over reading.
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
DO $t$ BEGIN PERFORM 1 FROM pumps pu LIMIT 1; PERFORM public.fiscal_year_dossier_internal(tenant_id,country_id,year) FROM public.fiscal_years LIMIT 1; END $t$;
