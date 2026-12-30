-- Transactional regression checks for migration 0196. Everything is rolled back; no business row is changed.
DO $tests$
DECLARE u uuid; v uuid; adm uuid; pa uuid; r record; e record; n int; cid uuid; ids uuid[]; res jsonb; exp_p numeric; exp_c numeric;
BEGIN
  BEGIN
    -- Policies
    IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='b2b_customer_orders' AND qual LIKE '%delivery_notes.view%') THEN
      RAISE EXCEPTION 'Delivery-note access still reads customer orders'; END IF;
    SELECT count(*) INTO n FROM pg_policies WHERE schemaname='public' AND tablename IN ('closure_events','closure_payments')
      AND policyname='Granular read' AND permissive='RESTRICTIVE' AND cmd='SELECT';
    IF n <> 2 THEN RAISE EXCEPTION 'Closure child read gates missing'; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='b2b_portal_requests' AND qual LIKE '%b2b_portal_client_active%') THEN
      RAISE EXCEPTION 'Portal request policy does not check the client state'; END IF;

    -- Portal: a deactivated client is no longer readable by its portal user.
    SELECT bp.user_id, bp.client_id INTO r FROM public.b2b_portal_users bp JOIN public.clients c ON c.id=bp.client_id WHERE bp.active AND c.is_active LIMIT 1;
    IF r.user_id IS NOT NULL THEN
      PERFORM set_config('request.jwt.claim.sub', r.user_id::text, true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', r.user_id)::text, true);
      IF NOT public.b2b_portal_client_active(r.client_id) THEN RAISE EXCEPTION 'Active portal client refused'; END IF;
      PERFORM set_config('request.jwt.claim.sub', '', true); PERFORM set_config('request.jwt.claims', '', true);
      UPDATE public.clients SET is_active = false WHERE id = r.client_id;
      PERFORM set_config('request.jwt.claim.sub', r.user_id::text, true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', r.user_id)::text, true);
      IF public.b2b_portal_client_active(r.client_id) THEN RAISE EXCEPTION 'Deactivated portal client still readable'; END IF;
    END IF;

    PERFORM set_config('request.jwt.claim.sub', '', true); PERFORM set_config('request.jwt.claims', '', true);
    -- Roles: a member cannot hand out a role holding permissions they lack; an admin holding them can.
    SELECT a.user_id, a.tenant_id INTO r FROM public.user_role_assignments a
      WHERE NOT EXISTS (SELECT 1 FROM public.platform_admins x WHERE x.user_id=a.user_id)
        AND NOT public.has_permission(a.user_id,'users.administer') ORDER BY a.user_id LIMIT 1;
    u := r.user_id;
    SELECT a.user_id, a.role_id INTO adm, cid FROM public.user_role_assignments a
      WHERE a.tenant_id = r.tenant_id AND public.has_permission(a.user_id,'users.administer')
        AND NOT EXISTS (SELECT 1 FROM public.platform_admins x WHERE x.user_id=a.user_id) ORDER BY a.user_id LIMIT 1;
    SELECT p.user_id INTO v FROM public.profiles p WHERE p.tenant_id = r.tenant_id AND p.user_id NOT IN (u, adm)
      AND NOT EXISTS (SELECT 1 FROM public.user_role_assignments a WHERE a.user_id=p.user_id AND a.role_id=cid) ORDER BY p.user_id LIMIT 1;
    IF u IS NULL OR adm IS NULL OR v IS NULL THEN RAISE EXCEPTION 'Role regression accounts missing'; END IF;
    PERFORM set_config('request.jwt.claim.sub', u::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', u)::text, true);
    BEGIN
      INSERT INTO public.user_role_assignments(user_id, tenant_id, role_id) VALUES (v, r.tenant_id, cid);
      RAISE EXCEPTION 'Higher role granted by a lower-privileged member' USING ERRCODE = 'Z0002';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM NOT LIKE 'Vous ne pouvez pas attribuer un rôle%' THEN RAISE; END IF;
    END;
    PERFORM set_config('request.jwt.claim.sub', adm::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', adm)::text, true);
    INSERT INTO public.user_role_assignments(user_id, tenant_id, role_id) VALUES (v, r.tenant_id, cid);

    PERFORM set_config('request.jwt.claim.sub', '', true); PERFORM set_config('request.jwt.claims', '', true);
    -- Perequation: amounts come from the lines, not from the caller.
    SELECT a.user_id INTO u FROM public.user_role_assignments a JOIN public.role_permissions rp ON rp.role_id=a.role_id JOIN public.permissions p ON p.id=rp.permission_id
      WHERE p.code='perequation.edit' AND NOT EXISTS (SELECT 1 FROM public.platform_admins x WHERE x.user_id=a.user_id)
        AND EXISTS (SELECT 1 FROM public.perequation_entries pe WHERE pe.status='pending' AND pe.claim_id IS NULL AND public.can_access_tenant_country_impl(a.user_id, pe.tenant_id, pe.country_id))
      ORDER BY a.user_id LIMIT 1;
    IF u IS NULL THEN RAISE EXCEPTION 'Perequation regression account missing'; END IF;
    SELECT pe.tenant_id, pe.country_id INTO r FROM public.perequation_entries pe WHERE pe.status='pending' AND pe.claim_id IS NULL
      AND public.can_access_tenant_country_impl(u, pe.tenant_id, pe.country_id) ORDER BY pe.id LIMIT 1;
    SELECT array_agg(id), sum(round(quantity_liters*rate_per_liter)), sum(round(quantity_liters*7)) INTO ids, exp_p, exp_c FROM (
      SELECT id, quantity_liters, rate_per_liter FROM public.perequation_entries pe WHERE pe.status='pending' AND pe.claim_id IS NULL
        AND pe.tenant_id=r.tenant_id AND pe.country_id=r.country_id AND pe.delivery_date >= DATE '2026-10-20' ORDER BY id LIMIT 3) s;
    PERFORM set_config('request.jwt.claim.sub', u::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', u)::text, true);
    cid := public.perequation_claim_action('create', jsonb_build_object('tenant_id', r.tenant_id, 'country_id', r.country_id,
      'entry_ids', to_jsonb(ids), 'period_from', '2026-12-01', 'period_to', '2026-12-31',
      'provision', 1, 'collected', 999999999, 'differential', 999999998));
    SELECT * INTO e FROM public.perequation_claims WHERE id = cid;
    IF e.provision_amount <> exp_p OR e.collected_amount <> exp_c OR e.differential_amount <> exp_c - exp_p OR e.lines_count <> 3 THEN
      RAISE EXCEPTION 'Claim amounts not derived from lines: % / % / % (expected % / %)', e.provision_amount, e.collected_amount, e.differential_amount, exp_p, exp_c; END IF;

    -- HSE: author and closure submitter cannot be supplied or rewritten.
    SELECT id, tenant_id, country_id INTO r FROM public.stations ORDER BY id LIMIT 1;
    INSERT INTO public.hse_nonconformities (tenant_id, country_id, station_id, title, severity, due_on, created_by, closure_submitted_by)
      VALUES (r.tenant_id, r.country_id, r.id, 'regression', 'minor', CURRENT_DATE + 5, adm, adm) RETURNING id INTO cid;
    SELECT * INTO e FROM public.hse_nonconformities WHERE id = cid;
    IF e.created_by IS DISTINCT FROM u OR e.closure_submitted_by IS NOT NULL THEN RAISE EXCEPTION 'HSE action author not pinned at creation'; END IF;
    PERFORM set_config('hse.rpc', '1', true);
    UPDATE public.hse_nonconformities SET status='pending_validation', closure_submitted_by = u, closure_submitted_at = now() WHERE id = cid;
    PERFORM set_config('hse.rpc', '', true);
    UPDATE public.hse_nonconformities SET closure_submitted_by = adm, created_by = adm, title = 'regression 2' WHERE id = cid;
    SELECT * INTO e FROM public.hse_nonconformities WHERE id = cid;
    IF e.closure_submitted_by IS DISTINCT FROM u OR e.created_by IS DISTINCT FROM u OR e.title <> 'regression 2' THEN
      RAISE EXCEPTION 'HSE closure submitter was rewritten'; END IF;
    -- The submitter cannot close their own corrective action.
    BEGIN
      PERFORM set_config('hse.rpc', '1', true);
      UPDATE public.hse_nonconformities SET status='closed', closed_by = u, closed_at = now() WHERE id = cid;
      RAISE EXCEPTION 'Submitter closed their own corrective action' USING ERRCODE = 'Z0002';
    EXCEPTION WHEN raise_exception THEN
      PERFORM set_config('hse.rpc', '', true);
      IF SQLERRM NOT LIKE 'La clôture doit être validée par une autre personne%' THEN RAISE; END IF;
    END;
    SELECT id INTO v FROM public.hse_checklists WHERE tenant_id = r.tenant_id AND country_id = r.country_id ORDER BY id LIMIT 1;
    IF v IS NOT NULL THEN
      INSERT INTO public.hse_inspections (tenant_id, country_id, station_id, checklist_id, inspected_on, inspector, created_by)
        VALUES (r.tenant_id, r.country_id, r.id, v, CURRENT_DATE, 'regression', adm) RETURNING id INTO cid;
      UPDATE public.hse_inspections SET created_by = adm, notes = 'x' WHERE id = cid;
      IF (SELECT created_by FROM public.hse_inspections WHERE id = cid) IS DISTINCT FROM u THEN RAISE EXCEPTION 'HSE inspection author not pinned'; END IF;
    END IF;

    -- HSE workflow: a closure goes through the server action (audited), and its submitter cannot validate it.
    PERFORM set_config('request.jwt.claim.sub', '', true); PERFORM set_config('request.jwt.claims', '', true);
    SELECT s.id, s.tenant_id, s.country_id INTO r FROM public.stations s JOIN public.profiles p ON p.user_id = adm AND p.tenant_id = s.tenant_id
      WHERE public.can_access_tenant_country_impl(adm, s.tenant_id, s.country_id) ORDER BY s.id LIMIT 1;
    IF r.id IS NULL THEN RAISE EXCEPTION 'HSE regression station missing'; END IF;
    PERFORM set_config('request.jwt.claim.sub', adm::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', adm)::text, true);
    INSERT INTO public.hse_nonconformities (tenant_id, country_id, station_id, title, severity, due_on)
      VALUES (r.tenant_id, r.country_id, r.id, 'regression workflow', 'minor', CURRENT_DATE + 5) RETURNING id INTO cid;
    IF public.hse_action('nonconformity', cid, 'submit_closure', NULL, jsonb_build_object('proof', 'regression')) <> 'pending_validation' THEN
      RAISE EXCEPTION 'HSE closure submission failed'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.audit_logs WHERE action = 'hse_nc_submit_closure' AND entity_id = cid::text) THEN
      RAISE EXCEPTION 'HSE audit trail missing'; END IF;
    BEGIN
      PERFORM public.hse_action('nonconformity', cid, 'validate_closure');
      RAISE EXCEPTION 'Submitter validated their own closure' USING ERRCODE = 'Z0002';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM NOT LIKE 'La clôture doit être validée par une autre personne%' THEN RAISE; END IF;
    END;

    -- API keys: rotation cuts the old key at once.
    SELECT user_id INTO pa FROM public.platform_admins ORDER BY user_id LIMIT 1;
    PERFORM set_config('request.jwt.claim.sub', pa::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', pa)::text, true);
    res := public.api_key_create(r.tenant_id, 'regression', 'test', ARRAY['stations:read'], ARRAY[r.country_id], 60, NULL, NULL);
    PERFORM public.api_key_rotate((res->>'id')::uuid, 168);
    SELECT status, expires_at INTO e FROM public.api_keys WHERE id = (res->>'id')::uuid;
    IF e.status <> 'revoked' OR e.expires_at > now() THEN RAISE EXCEPTION 'Rotated key still usable'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.audit_logs WHERE action = 'api_key.rotate' AND entity_id = res->>'id') THEN RAISE EXCEPTION 'Key rotation audit trail missing'; END IF;
    IF (SELECT count(*) FROM public.api_keys WHERE rotated_from = (res->>'id')::uuid AND status='active') <> 1 THEN RAISE EXCEPTION 'Replacement key missing'; END IF;

    RAISE EXCEPTION 'regression_passed' USING ERRCODE = 'Z0001';
  EXCEPTION WHEN SQLSTATE 'Z0001' THEN
    RAISE NOTICE 'PASS: delegated roles, portal, order and closure reads, claim amounts, HSE authors, key rotation';
  END;
END $tests$;
