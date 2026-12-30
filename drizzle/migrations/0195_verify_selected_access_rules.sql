-- Transactional regression checks for migration 0194. No business rows are changed.
DO $tests$
DECLARE u uuid; e record; n int;
BEGIN
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='profiles'
       AND policyname='Active account for own profile update' AND permissive='RESTRICTIVE' AND cmd='UPDATE') THEN
      RAISE EXCEPTION 'Suspended profile policy missing'; END IF;
    SELECT count(*) INTO n FROM pg_policies WHERE schemaname='public' AND tablename='price_structures'
      AND permissive='PERMISSIVE' AND cmd IN ('INSERT','UPDATE','DELETE')
      AND coalesce(qual, with_check) NOT LIKE '%can_access_tenant_country%';
    IF n > 0 THEN RAISE EXCEPTION 'Unscoped price write policy remains'; END IF;

    SELECT user_id INTO u FROM public.profiles p
      WHERE NOT EXISTS (SELECT 1 FROM public.platform_admins x WHERE x.user_id = p.user_id) ORDER BY user_id LIMIT 1;
    PERFORM set_config('request.jwt.claim.sub', u::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', u)::text, true);

    -- Suspended account: own profile edits refused.
    PERFORM set_config('request.jwt.claim.sub', '', true); PERFORM set_config('request.jwt.claims', '', true);
    UPDATE public.profiles SET is_active = false WHERE user_id = u;
    PERFORM set_config('request.jwt.claim.sub', u::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', u)::text, true);
    BEGIN
      UPDATE public.profiles SET full_name = 'x' WHERE user_id = u;
      RAISE EXCEPTION 'Suspended profile edit accepted' USING ERRCODE = 'Z0002';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM NOT LIKE 'Compte désactivé%' THEN RAISE; END IF;
    END;

    -- Perequation author stays pinned.
    SELECT id, user_id INTO e FROM public.perequation_entries WHERE user_id <> u ORDER BY id LIMIT 1;
    IF e.id IS NOT NULL THEN
      UPDATE public.perequation_entries SET user_id = u WHERE id = e.id;
      IF (SELECT user_id FROM public.perequation_entries WHERE id = e.id) IS DISTINCT FROM e.user_id THEN
        RAISE EXCEPTION 'Perequation author was rewritten'; END IF;
    END IF;

    -- Negative official price refused.
    BEGIN
      UPDATE public.price_structures SET super_price = -1 WHERE id = (SELECT id FROM public.price_structures ORDER BY id LIMIT 1);
      IF FOUND THEN RAISE EXCEPTION 'Negative price accepted' USING ERRCODE = 'Z0002'; END IF;
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM NOT LIKE 'Prix négatif%' THEN RAISE; END IF;
    END;

    -- HSE: postponing a deadline without hse.manage is refused; advancing it is allowed.
    IF public.has_permission(u, 'hse.manage') THEN RAISE EXCEPTION 'Regression account must not manage HSE'; END IF;
    SELECT id, tenant_id, country_id INTO e FROM public.stations ORDER BY id LIMIT 1;
    PERFORM set_config('hse.rpc', '1', true);
    INSERT INTO public.hse_nonconformities (tenant_id, country_id, station_id, title, severity, status, due_on)
      VALUES (e.tenant_id, e.country_id, e.id, 'regression', 'minor', 'open', CURRENT_DATE) RETURNING id INTO e.id;
    PERFORM set_config('hse.rpc', '', true);
    UPDATE public.hse_nonconformities SET due_on = CURRENT_DATE - 1 WHERE id = e.id;
    BEGIN
      UPDATE public.hse_nonconformities SET due_on = CURRENT_DATE + 30 WHERE id = e.id;
      RAISE EXCEPTION 'Deadline postponed without hse.manage' USING ERRCODE = 'Z0002';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM NOT LIKE 'Report d''échéance%' THEN RAISE; END IF;
    END;
    BEGIN
      UPDATE public.hse_nonconformities SET due_on = NULL WHERE id = e.id;
      RAISE EXCEPTION 'Deadline cleared without hse.manage' USING ERRCODE = 'Z0002';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM NOT LIKE 'Report d''échéance%' THEN RAISE; END IF;
    END;
    RAISE EXCEPTION 'regression_passed' USING ERRCODE = 'Z0001';
  EXCEPTION WHEN SQLSTATE 'Z0001' THEN
    RAISE NOTICE 'PASS: suspended profile, scoped prices, pinned perequation author, HSE deadline';
  END;
END $tests$;
