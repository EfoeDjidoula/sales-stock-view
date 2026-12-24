-- Regression suite for permission-gated reads and server-pinned authorship.
-- Every fixture is rolled back in a subtransaction.
DO $$
DECLARE u uuid; u2 uuid; s uuid; s2 uuid; te uuid; co uuid; tk uuid; pr uuid; c uuid; cl uuid; own uuid; n bigint; st text;
 ref text := 'REGRESSION-' || gen_random_uuid()::text; insp uuid; itm uuid;
BEGIN
  WITH perms AS (
    SELECT ura.user_id, array_agg(DISTINCT p.code) codes FROM user_role_assignments ura
    JOIN role_permissions rp ON rp.role_id = ura.role_id JOIN permissions p ON p.id = rp.permission_id GROUP BY 1)
  SELECT pf.user_id, pf.tenant_id, sa.station_id INTO u, te, s
  FROM profiles pf JOIN perms ON perms.user_id = pf.user_id JOIN station_assignments sa ON sa.user_id = pf.user_id
  JOIN tenants t ON t.id = pf.tenant_id
  WHERE pf.is_active AND 'stock.create' = ANY(codes) AND 'sales.create' = ANY(codes) AND 'sales.view' = ANY(codes)
    AND NOT 'stock.validate' = ANY(codes)
    AND NOT EXISTS (SELECT 1 FROM platform_admins pa WHERE pa.user_id = pf.user_id)
    AND NOT EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = pf.user_id AND ur.role IN ('admin','manager'))
    AND (SELECT count(*) FROM station_assignments x WHERE x.user_id = pf.user_id) = 1
    AND tenant_write_allowed(pf.tenant_id)
  ORDER BY pf.user_id LIMIT 1;
  IF u IS NULL THEN RAISE NOTICE 'SKIP: no station-operator fixture'; RETURN; END IF;
  SELECT country_id INTO co FROM stations WHERE id = s;
  SELECT id INTO s2 FROM stations WHERE tenant_id = te AND country_id = co AND id <> s ORDER BY id LIMIT 1;
  SELECT id, product_id INTO tk, pr FROM tanks WHERE station_id = s AND product_id IS NOT NULL ORDER BY id LIMIT 1;
  WITH perms AS (
    SELECT ura.user_id, array_agg(DISTINCT p.code) codes FROM user_role_assignments ura
    JOIN role_permissions rp ON rp.role_id = ura.role_id JOIN permissions p ON p.id = rp.permission_id GROUP BY 1)
  SELECT pf.user_id INTO u2 FROM profiles pf JOIN perms ON perms.user_id = pf.user_id
  WHERE pf.is_active AND pf.tenant_id = te AND NOT 'carriers.view' = ANY(codes)
    AND NOT EXISTS (SELECT 1 FROM platform_admins pa WHERE pa.user_id = pf.user_id) LIMIT 1;
  BEGIN
    PERFORM set_config('request.jwt.claim.sub', u::text, true);
    PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);

    -- Stock: a direct entry by a non-validator stays pending; an orphan transfer receipt is refused.
    IF tk IS NOT NULL THEN
      SET LOCAL ROLE authenticated;
      INSERT INTO stock_movements(tenant_id, country_id, location_type, station_id, tank_id, product_id, movement_type, quantity, reference, movement_date)
      VALUES (te, co, 'station', s, tk, pr, 'entry', 1, ref, now() - interval '1 minute');
      RESET ROLE;
      SELECT status INTO st FROM stock_movements WHERE reference = ref;
      IF st IS DISTINCT FROM 'pending' THEN RAISE EXCEPTION 'Direct entry not pending: %', st; END IF;
      SET LOCAL ROLE authenticated;
      BEGIN
        INSERT INTO stock_movements(tenant_id, country_id, location_type, station_id, tank_id, product_id, movement_type, quantity, reference, movement_date, transfer_id)
        VALUES (te, co, 'station', s, tk, pr, 'transfer_in', 1, ref || '-T', now() - interval '1 minute', gen_random_uuid());
        RAISE EXCEPTION 'Orphan transfer receipt accepted' USING ERRCODE = 'Z0002';
      EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Réception de transfert refusée%' THEN RAISE; END IF; END;
      RESET ROLE;
    ELSE RAISE NOTICE 'SKIP stock: no tank fixture'; END IF;

    -- Closure: sales cannot be entered for a station the user is not attached to.
    IF s2 IS NOT NULL AND is_module_enabled(te, co, 'ventes') THEN
      PERFORM set_config('request.jwt.claim.sub', '', true);
      PERFORM set_config('request.jwt.claims', '', true);
      INSERT INTO daily_closures(station_id, closure_date) VALUES (s2, DATE '2001-01-01') RETURNING id INTO c;
      PERFORM set_config('request.jwt.claim.sub', u::text, true);
      PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      BEGIN
        INSERT INTO closure_sales(closure_id, tenant_id, country_id, product_id, volume_mode, volume, unit_price, amount)
        VALUES (c, te, co, pr, 'manual', 1, 1, 1);
        RAISE EXCEPTION 'Sale accepted on unassigned station' USING ERRCODE = 'Z0002';
      EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Saisie refusée%' THEN RAISE; END IF; END;
      -- Contract invoices are no longer readable by tenant members.
      SELECT count(*) INTO n FROM contract_invoices;
      IF n <> 0 THEN RAISE EXCEPTION 'Tenant member reads contract invoices'; END IF;
      RESET ROLE;
    ELSE RAISE NOTICE 'SKIP closure: no second station'; END IF;

    -- Carriers hidden without carriers.view.
    IF u2 IS NOT NULL AND EXISTS (SELECT 1 FROM logistics_carriers WHERE tenant_id = te) THEN
      PERFORM set_config('request.jwt.claim.sub', u2::text, true);
      PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', u2, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      SELECT count(*) INTO n FROM logistics_carriers;
      RESET ROLE;
      IF n <> 0 THEN RAISE EXCEPTION 'Carriers readable without carriers.view'; END IF;
      PERFORM set_config('request.jwt.claim.sub', u::text, true);
      PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
    ELSE RAISE NOTICE 'SKIP carriers: no fixture'; END IF;

    -- Ownership cannot be reassigned.
    SELECT id, user_id INTO cl, own FROM clients WHERE tenant_id = te AND user_id <> u ORDER BY id LIMIT 1;
    IF cl IS NOT NULL THEN
      UPDATE clients SET user_id = u WHERE id = cl;
      IF (SELECT user_id FROM clients WHERE id = cl) IS DISTINCT FROM own THEN RAISE EXCEPTION 'Client owner reassigned'; END IF;
    END IF;
    SELECT id, created_by INTO cl, own FROM fiscal_years WHERE tenant_id = te AND created_by <> u AND status = 'open' ORDER BY id LIMIT 1;
    IF cl IS NOT NULL THEN
      UPDATE fiscal_years SET created_by = u WHERE id = cl;
      IF (SELECT created_by FROM fiscal_years WHERE id = cl) IS DISTINCT FROM own THEN RAISE EXCEPTION 'Fiscal year creator reassigned'; END IF;
    END IF;

    -- HSE: an answer from another checklist is refused.
    SELECT i.id, it.id INTO insp, itm FROM hse_inspections i JOIN hse_checklist_items it
      ON it.tenant_id = i.tenant_id AND it.country_id = i.country_id AND it.checklist_id <> i.checklist_id
      WHERE i.status = 'draft' LIMIT 1;
    IF insp IS NOT NULL THEN
      BEGIN
        INSERT INTO hse_inspection_answers(tenant_id, country_id, inspection_id, item_id)
        SELECT tenant_id, country_id, insp, itm FROM hse_inspections WHERE id = insp;
        RAISE EXCEPTION 'Foreign checklist answer accepted' USING ERRCODE = 'Z0002';
      EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Ce point de contrôle%' THEN RAISE; END IF; END;
    ELSE RAISE NOTICE 'SKIP hse: no draft inspection fixture'; END IF;

    -- A deactivated user cannot rename themself.
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claims', '', true);
    UPDATE profiles SET is_active = false WHERE user_id = u;
    PERFORM set_config('request.jwt.claim.sub', u::text, true);
    PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
    BEGIN
      UPDATE profiles SET full_name = ref WHERE user_id = u;
      RAISE EXCEPTION 'Deactivated user renamed' USING ERRCODE = 'Z0002';
    EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Compte désactivé%' THEN RAISE; END IF; END;

    RAISE EXCEPTION 'Fixtures successfully tested, roll back' USING ERRCODE = 'Z0001';
  EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  IF EXISTS (SELECT 1 FROM stock_movements WHERE reference LIKE ref || '%') OR EXISTS (SELECT 1 FROM profiles WHERE user_id = u AND NOT is_active) THEN
    RAISE EXCEPTION 'Regression fixtures leaked';
  END IF;
END $$;
