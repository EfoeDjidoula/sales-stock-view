-- Transactional regression checks: everything is rolled back, no business row is changed.
DO $tests$
DECLARE u uuid; m uuid; e record; s record; c uuid; d date;
BEGIN
  BEGIN
    -- Suspended account loses its permissions at once.
    SELECT ura.user_id INTO u FROM public.user_role_assignments ura
      JOIN public.role_permissions rp ON rp.role_id = ura.role_id
      JOIN public.permissions p ON p.id = rp.permission_id AND p.code = 'users.create'
      JOIN public.profiles pr ON pr.user_id = ura.user_id AND pr.is_active
      WHERE NOT EXISTS (SELECT 1 FROM public.platform_admins x WHERE x.user_id = ura.user_id) ORDER BY 1 LIMIT 1;
    IF u IS NULL THEN RAISE EXCEPTION 'No account with users.create'; END IF;
    IF NOT public.has_permission(u, 'users.create') THEN RAISE EXCEPTION 'Active account lost users.create'; END IF;
    UPDATE public.profiles SET is_active = false WHERE user_id = u;
    IF public.has_permission(u, 'users.create') THEN RAISE EXCEPTION 'Suspended account keeps users.create'; END IF;
    UPDATE public.profiles SET is_active = true WHERE user_id = u;

    -- Perequation: a direct API write cannot attach a line to a claim.
    SELECT pe.id, pe.tenant_id, pe.country_id, pe.quantity_liters INTO e FROM public.perequation_entries pe
      WHERE pe.status = 'pending' AND pe.claim_id IS NULL ORDER BY pe.id LIMIT 1;
    IF e.id IS NOT NULL THEN
      INSERT INTO public.perequation_claims (tenant_id, country_id, number, period_from, period_to, lines_count, volume_liters, provision_amount, collected_amount, differential_amount)
      VALUES (e.tenant_id, e.country_id, 'RPQ-TEST-0001', CURRENT_DATE, CURRENT_DATE, 0, 0, 0, 0, 0) RETURNING id INTO c;
      SELECT ura.user_id INTO m FROM public.user_role_assignments ura
        JOIN public.role_permissions rp ON rp.role_id = ura.role_id
        JOIN public.permissions p ON p.id = rp.permission_id AND p.code = 'perequation.edit'
        JOIN public.profiles pr ON pr.user_id = ura.user_id AND pr.is_active AND pr.tenant_id = e.tenant_id
        JOIN public.user_roles r ON r.user_id = ura.user_id AND r.role IN ('admin','manager')
        WHERE NOT EXISTS (SELECT 1 FROM public.platform_admins x WHERE x.user_id = ura.user_id)
          AND public.can_access_tenant_country(ura.user_id, e.tenant_id, e.country_id) ORDER BY 1 LIMIT 1;
      IF m IS NULL THEN RAISE EXCEPTION 'No perequation editor for the regression'; END IF;
      PERFORM set_config('request.jwt.claim.sub', m::text, true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', m, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      BEGIN
        UPDATE public.perequation_entries SET claim_id = c WHERE id = e.id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Regression editor cannot reach the line' USING ERRCODE = 'Z0003'; END IF;
        RAISE EXCEPTION 'Direct claim link accepted' USING ERRCODE = 'Z0002';
      EXCEPTION WHEN raise_exception THEN
        IF SQLERRM NOT LIKE 'Rattachement à une réclamation%' THEN RAISE; END IF;
      END;
      BEGIN
        UPDATE public.perequation_entries SET status = 'claimed' WHERE id = e.id;
        RAISE EXCEPTION 'Direct claimed status accepted' USING ERRCODE = 'Z0002';
      EXCEPTION WHEN raise_exception THEN
        IF SQLERRM NOT LIKE 'Rattachement à une réclamation%' THEN RAISE; END IF;
      END;
      -- The ordinary "received" toggle of an unclaimed line still works.
      UPDATE public.perequation_entries SET status = 'received', received_date = CURRENT_DATE WHERE id = e.id;
      IF NOT FOUND THEN RAISE EXCEPTION 'Received toggle refused'; END IF;
      RESET ROLE;
      -- Server workflow attaches the line; it is then frozen for direct writes.
      UPDATE public.perequation_entries SET status = 'claimed', claim_id = c, received_date = NULL WHERE id = e.id;
      SET LOCAL ROLE authenticated;
      BEGIN
        UPDATE public.perequation_entries SET quantity_liters = e.quantity_liters + 1 WHERE id = e.id;
        RAISE EXCEPTION 'Claimed line edited' USING ERRCODE = 'Z0002';
      EXCEPTION WHEN raise_exception THEN
        IF SQLERRM NOT LIKE 'Ligne rattachée à une réclamation%' THEN RAISE; END IF;
      END;
      BEGIN
        UPDATE public.perequation_entries SET claim_id = NULL, status = 'pending' WHERE id = e.id;
        RAISE EXCEPTION 'Claimed line detached' USING ERRCODE = 'Z0002';
      EXCEPTION WHEN raise_exception THEN
        IF SQLERRM NOT LIKE 'Ligne rattachée à une réclamation%' THEN RAISE; END IF;
      END;
      RESET ROLE;
    END IF;

    -- HSE: without hse.manage, the first deadline is bounded by severity.
    SELECT user_id INTO u FROM public.profiles p
      WHERE NOT EXISTS (SELECT 1 FROM public.platform_admins x WHERE x.user_id = p.user_id)
        AND NOT public.has_permission_impl(p.user_id, 'hse.manage') ORDER BY user_id LIMIT 1;
    PERFORM set_config('request.jwt.claim.sub', u::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', u)::text, true);
    SELECT id, tenant_id, country_id INTO s FROM public.stations ORDER BY id LIMIT 1;
    BEGIN
      INSERT INTO public.hse_nonconformities (tenant_id, country_id, station_id, title, severity, due_on)
        VALUES (s.tenant_id, s.country_id, s.id, 'regression', 'critical', CURRENT_DATE + 365);
      RAISE EXCEPTION 'Distant first deadline accepted' USING ERRCODE = 'Z0002';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM NOT LIKE 'Échéance au-delà du délai maximal (7 jours)%' THEN RAISE; END IF;
    END;
    INSERT INTO public.hse_nonconformities (tenant_id, country_id, station_id, title, severity, due_on)
      VALUES (s.tenant_id, s.country_id, s.id, 'regression', 'major', NULL) RETURNING due_on INTO d;
    IF d IS DISTINCT FROM CURRENT_DATE + 15 THEN RAISE EXCEPTION 'Missing deadline not defaulted (%)', d; END IF;
    INSERT INTO public.hse_nonconformities (tenant_id, country_id, station_id, title, severity, due_on)
      VALUES (s.tenant_id, s.country_id, s.id, 'regression', 'minor', CURRENT_DATE + 30) RETURNING due_on INTO d;
    IF d IS DISTINCT FROM CURRENT_DATE + 30 THEN RAISE EXCEPTION 'Allowed deadline altered'; END IF;
    RAISE EXCEPTION 'regression_passed' USING ERRCODE = 'Z0001';
  EXCEPTION WHEN SQLSTATE 'Z0001' THEN
    RESET ROLE;
    RAISE NOTICE 'PASS: suspended rights, claim links, HSE first deadline';
  END;
END $tests$;
