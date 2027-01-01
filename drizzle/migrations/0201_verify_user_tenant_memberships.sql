-- Privileged regression for multi-company users. Everything is rolled back by the inner block.
DO $tests$
DECLARE adm uuid; u uuid; x uuid; y uuid; yc uuid; xc uuid; r uuid; role0 uuid; countries0 uuid[]; stations0 uuid[]; z uuid; failed boolean;
BEGIN
  SELECT user_id INTO adm FROM public.platform_admins LIMIT 1;
  IF adm IS NULL THEN RAISE EXCEPTION 'No regression administrator'; END IF;
  SELECT p.user_id, p.tenant_id INTO u, x FROM public.profiles p
   WHERE p.is_active AND p.tenant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.platform_admins a WHERE a.user_id = p.user_id)
     AND NOT EXISTS (SELECT 1 FROM public.b2b_portal_users b WHERE b.user_id = p.user_id)
     AND NOT EXISTS (SELECT 1 FROM public.user_tenant_memberships m WHERE m.user_id = p.user_id)
     AND EXISTS (SELECT 1 FROM public.user_role_assignments a WHERE a.user_id = p.user_id)
     AND EXISTS (SELECT 1 FROM public.user_country_access c WHERE c.user_id = p.user_id)
   ORDER BY p.created_at LIMIT 1;
  SELECT t.id, tc.country_id INTO y, yc FROM public.tenants t JOIN public.tenant_countries tc ON tc.tenant_id = t.id AND tc.is_active
   WHERE t.status = 'active' AND t.id <> x
     AND NOT EXISTS (SELECT 1 FROM public.tenant_countries o WHERE o.tenant_id = x AND o.country_id = tc.country_id) LIMIT 1;
  SELECT t.id INTO z FROM public.tenants t WHERE t.status = 'active' AND t.id NOT IN (x, y) LIMIT 1;
  SELECT id INTO r FROM public.roles WHERE code = 'viewer' AND tenant_id IS NULL;
  IF u IS NULL OR y IS NULL OR r IS NULL THEN RAISE EXCEPTION 'Missing fixtures (user %, company %, role %)', u, y, r; END IF;
  SELECT a.role_id INTO role0 FROM public.user_role_assignments a WHERE a.user_id = u;
  SELECT array_agg(c.country_id ORDER BY c.country_id) INTO countries0 FROM public.user_country_access c WHERE c.user_id = u;
  SELECT COALESCE(array_agg(s.station_id ORDER BY s.station_id), '{}') INTO stations0 FROM public.station_assignments s WHERE s.user_id = u;
  xc := countries0[1];

  BEGIN
    -- 1. A company user cannot attach anyone to another company.
    PERFORM set_config('request.jwt.claim.sub', u::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
    failed := false;
    BEGIN PERFORM public.workspace_attach_user(u, y, r, ARRAY[yc]); EXCEPTION WHEN insufficient_privilege THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'A company user attached an account to another company'; END IF;
    failed := false;
    BEGIN PERFORM public.workspace_switch(y); EXCEPTION WHEN insufficient_privilege THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'Switch to an unattached company accepted'; END IF;

    -- 2. The super admin attaches; nothing changes for the user until they switch.
    PERFORM set_config('request.jwt.claim.sub', adm::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
    failed := false;
    BEGIN PERFORM public.workspace_attach_user(u, y, r, ARRAY[xc]); EXCEPTION WHEN OTHERS THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'A country of another company was accepted'; END IF;
    PERFORM public.workspace_attach_user(u, y, r, ARRAY[yc]);
    IF (SELECT count(*) FROM public.user_tenant_memberships WHERE user_id = u) <> 2 THEN RAISE EXCEPTION 'Expected home + attached rows'; END IF;
    IF (SELECT tenant_id FROM public.profiles WHERE user_id = u) <> x THEN RAISE EXCEPTION 'Attach moved the user'; END IF;

    -- 3. After the switch, only the second company is reachable, with its own role and countries.
    PERFORM set_config('request.jwt.claim.sub', u::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
    IF public.can_access_tenant_impl(u, y) THEN RAISE EXCEPTION 'Second company reachable before switching'; END IF;
    IF (SELECT count(*) FROM public.my_workspaces()) <> 2 THEN RAISE EXCEPTION 'Workspaces not listed'; END IF;
    PERFORM public.workspace_switch(y);
    IF NOT public.can_access_tenant_impl(u, y) OR public.can_access_tenant_impl(u, x) THEN RAISE EXCEPTION 'Company isolation broken after switch'; END IF;
    IF NOT public.can_access_tenant_country_impl(u, y, yc) OR public.can_access_tenant_country_impl(u, x, xc) THEN RAISE EXCEPTION 'Country isolation broken after switch'; END IF;
    IF EXISTS (SELECT 1 FROM public.user_role_assignments WHERE user_id = u AND (tenant_id <> y OR role_id <> r))
       OR EXISTS (SELECT 1 FROM public.user_country_access WHERE user_id = u AND (tenant_id <> y OR country_id <> yc))
       OR EXISTS (SELECT 1 FROM public.station_assignments WHERE user_id = u) THEN RAISE EXCEPTION 'Rights of the first company leaked into the second'; END IF;
    IF (SELECT count(*) FROM public.user_roles WHERE user_id = u) <> 1 THEN RAISE EXCEPTION 'Legacy role not swapped'; END IF;
    IF z IS NOT NULL THEN
      failed := false;
      BEGIN PERFORM public.workspace_switch(z); EXCEPTION WHEN insufficient_privilege THEN failed := true; END;
      IF NOT failed THEN RAISE EXCEPTION 'Switch to a third, unattached company accepted'; END IF;
    END IF;

    -- 4. Coming back restores exactly the original rights.
    PERFORM public.workspace_switch(x);
    IF (SELECT tenant_id FROM public.profiles WHERE user_id = u) <> x
       OR (SELECT a.role_id FROM public.user_role_assignments a WHERE a.user_id = u) <> role0
       OR (SELECT array_agg(c.country_id ORDER BY c.country_id) FROM public.user_country_access c WHERE c.user_id = u AND c.tenant_id = x) IS DISTINCT FROM countries0
       OR (SELECT COALESCE(array_agg(s.station_id ORDER BY s.station_id), '{}') FROM public.station_assignments s WHERE s.user_id = u) IS DISTINCT FROM stations0
       OR public.can_access_tenant_impl(u, y) THEN RAISE EXCEPTION 'Original rights not restored'; END IF;

    -- 5. Detaching while the user works there sends them home and removes the access.
    PERFORM public.workspace_switch(y);
    PERFORM set_config('request.jwt.claim.sub', adm::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
    failed := false;
    BEGIN PERFORM public.workspace_detach_user(u, x); EXCEPTION WHEN OTHERS THEN failed := true; END;
    IF NOT failed THEN RAISE EXCEPTION 'Original company detached'; END IF;
    PERFORM public.workspace_detach_user(u, y);
    IF (SELECT tenant_id FROM public.profiles WHERE user_id = u) <> x OR EXISTS (SELECT 1 FROM public.user_tenant_memberships WHERE user_id = u)
       OR (SELECT a.role_id FROM public.user_role_assignments a WHERE a.user_id = u) <> role0 THEN RAISE EXCEPTION 'Detach did not restore the single company'; END IF;
    RAISE EXCEPTION 'rollback' USING ERRCODE = 'Z0001';
  EXCEPTION WHEN SQLSTATE 'Z0001' THEN RAISE NOTICE 'PASS: multi-company attach, switch, isolation, restore, detach'; END;
  IF EXISTS (SELECT 1 FROM public.user_tenant_memberships WHERE user_id = u) OR (SELECT tenant_id FROM public.profiles WHERE user_id = u) <> x THEN RAISE EXCEPTION 'Regression changes leaked'; END IF;
END $tests$;
