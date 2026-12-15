-- 1) Per-request memo for the row-level access helpers.
--    Each helper keeps its exact logic in <name>_impl; the public name becomes a thin
--    wrapper that reuses the result inside one READ ONLY transaction (PostgREST GET /
--    STABLE RPC). Read-write transactions always recompute.
DO $do$
DECLARE
  s record;
  _oid oid;
  _def text;
  _key text;
BEGIN
  FOR s IN
    SELECT * FROM (VALUES
      ('can_access_tenant_country', '_user_id uuid, _tenant_id uuid, _country_id uuid', ARRAY['_user_id','_tenant_id','_country_id'], 'boolean'),
      ('can_access_tenant',         '_user_id uuid, _tenant_id uuid',                   ARRAY['_user_id','_tenant_id'],               'boolean'),
      ('is_module_enabled',         '_tenant_id uuid, _country_id uuid, _module_key text', ARRAY['_tenant_id','_country_id','_module_key'], 'boolean'),
      ('has_permission',            '_user_id uuid, _permission_code text',             ARRAY['_user_id','_permission_code'],         'boolean'),
      ('has_role',                  '_user_id uuid, _role app_role',                    ARRAY['_user_id','_role'],                    'boolean'),
      ('is_platform_admin',         '_user_id uuid',                                    ARRAY['_user_id'],                            'boolean'),
      ('station_in_my_scope',       '_station_id uuid',                                 ARRAY['_station_id'],                         'boolean'),
      ('get_user_tenant',           '_user_id uuid',                                    ARRAY['_user_id'],                            'uuid')
    ) AS t(fname, decl, args, rtype)
  LOOP
    IF to_regproc('public.' || s.fname || '_impl') IS NULL THEN
      SELECT p.oid INTO STRICT _oid FROM pg_proc p
       WHERE p.pronamespace = 'public'::regnamespace AND p.proname = s.fname;
      _def := pg_get_functiondef(_oid);
      IF position('FUNCTION public.' || s.fname || '(' IN _def) = 0 THEN
        RAISE EXCEPTION 'unexpected definition for %', s.fname;
      END IF;
      EXECUTE replace(_def, 'FUNCTION public.' || s.fname || '(', 'FUNCTION public.' || s.fname || '_impl(');
    END IF;
    EXECUTE format('REVOKE ALL ON FUNCTION public.%I(%s) FROM PUBLIC, anon, authenticated', s.fname || '_impl', s.decl);

    SELECT string_agg(format('coalesce(%s::text, %L)', a, '~'), ' || ''|'' || ') INTO _key FROM unnest(s.args) a;

    EXECUTE format($f$
      CREATE OR REPLACE FUNCTION public.%1$I(%2$s)
      RETURNS %3$s
      LANGUAGE plpgsql
      STABLE SECURITY DEFINER
      SET search_path TO 'public'
      AS $w$
      DECLARE
        _k text;
        _raw text;
        _m jsonb;
        _r %3$s;
      BEGIN
        IF current_setting('transaction_read_only', true) IS DISTINCT FROM 'on' THEN
          RETURN public.%4$I(%5$s);
        END IF;
        _k := %6$L || coalesce(auth.uid()::text, '~') || '|' || %7$s;
        _raw := current_setting('lumatek_rls.memo', true);
        IF _raw IS NOT NULL AND _raw <> '' THEN
          _m := _raw::jsonb;
          IF _m ? _k THEN
            RETURN (_m ->> _k)::%3$s;
          END IF;
        END IF;
        _r := public.%4$I(%5$s);
        _raw := current_setting('lumatek_rls.memo', true);
        IF _raw IS NULL OR _raw = '' THEN
          _m := '{}'::jsonb;
        ELSE
          _m := _raw::jsonb;
        END IF;
        IF _raw IS NULL OR length(_raw) < 60000 THEN
          PERFORM set_config('lumatek_rls.memo', (_m || jsonb_build_object(_k, _r))::text, true);
        END IF;
        RETURN _r;
      END
      $w$
    $f$, s.fname, s.decl, s.rtype, s.fname || '_impl', array_to_string(s.args, ', '), s.fname || '|', _key);
  END LOOP;
END
$do$;

-- 2) Scope and foreign-key indexes for the lists read on every screen.
CREATE INDEX IF NOT EXISTS logistics_trip_loads_scope_idx ON public.logistics_trip_loads (tenant_id, country_id, id);
CREATE INDEX IF NOT EXISTS logistics_trip_loads_trip_idx ON public.logistics_trip_loads (trip_id);
CREATE INDEX IF NOT EXISTS logistics_load_deliveries_scope_idx ON public.logistics_load_deliveries (tenant_id, country_id, id);
CREATE INDEX IF NOT EXISTS logistics_load_deliveries_trip_idx ON public.logistics_load_deliveries (trip_id);
CREATE INDEX IF NOT EXISTS logistics_discharges_scope_idx ON public.logistics_discharges (tenant_id, country_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS logistics_discharges_station_idx ON public.logistics_discharges (station_id, created_at DESC);
CREATE INDEX IF NOT EXISTS logistics_discharges_trip_idx ON public.logistics_discharges (trip_id);
CREATE INDEX IF NOT EXISTS logistics_delivery_notes_scope_idx ON public.logistics_delivery_notes (tenant_id, country_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS logistics_delivery_notes_station_idx ON public.logistics_delivery_notes (station_id);
CREATE INDEX IF NOT EXISTS logistics_trip_events_scope_idx ON public.logistics_trip_events (tenant_id, country_id, created_at DESC);
CREATE INDEX IF NOT EXISTS logistics_compartments_scope_idx ON public.logistics_compartments (tenant_id, country_id);
CREATE INDEX IF NOT EXISTS logistics_documents_scope_idx ON public.logistics_documents (tenant_id, country_id);
CREATE INDEX IF NOT EXISTS logistics_drivers_scope_idx ON public.logistics_drivers (tenant_id, country_id);
CREATE INDEX IF NOT EXISTS reconciliations_scope_idx ON public.reconciliations (tenant_id, country_id, recon_date DESC);
CREATE INDEX IF NOT EXISTS index_tank_readings_scope_idx ON public.index_tank_readings (tenant_id, country_id, entry_date DESC);
CREATE INDEX IF NOT EXISTS index_entries_scope_date_idx ON public.index_entries (tenant_id, country_id, entry_date DESC);
CREATE INDEX IF NOT EXISTS pump_index_entries_scope_date_idx ON public.pump_index_entries (tenant_id, country_id, entry_date DESC);
CREATE INDEX IF NOT EXISTS closure_sales_scope_idx ON public.closure_sales (tenant_id, country_id);
CREATE INDEX IF NOT EXISTS stock_movements_scope_date_idx ON public.stock_movements (tenant_id, country_id, movement_date DESC);
CREATE INDEX IF NOT EXISTS stock_movements_station_date_idx ON public.stock_movements (station_id, movement_date DESC);
CREATE INDEX IF NOT EXISTS depot_lifting_orders_scope_idx ON public.depot_lifting_orders (tenant_id, country_id, created_at DESC);
CREATE INDEX IF NOT EXISTS role_permissions_permission_idx ON public.role_permissions (permission_id);
CREATE INDEX IF NOT EXISTS index_entry_events_scope_idx ON public.index_entry_events (tenant_id, country_id, created_at DESC);

ANALYZE public.logistics_trip_loads;
ANALYZE public.logistics_load_deliveries;
ANALYZE public.logistics_discharges;
ANALYZE public.logistics_delivery_notes;
ANALYZE public.profiles;
ANALYZE public.user_role_assignments;
ANALYZE public.role_permissions;
ANALYZE public.license_modules;
ANALYZE public.tenant_countries;