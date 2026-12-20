-- Privileged regression checks (run as a verification migration). Every change is rolled back by the inner block.
DO $tests$
DECLARE u uuid; other uuid; te uuid; co uuid; cid uuid; conn uuid; adm uuid; active boolean; m text;
BEGIN
 BEGIN
  IF has_function_privilege('authenticated', 'public.webhook_enqueue(uuid,uuid,text,jsonb)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.workflow_auto_escalate()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Internal routine callable by signed-in users';
  END IF;

  -- A non-admin user cannot read someone else's write access.
  SELECT ura.user_id, p.module INTO other, m FROM public.user_role_assignments ura
    JOIN public.role_permissions rp ON rp.role_id = ura.role_id JOIN public.permissions p ON p.id = rp.permission_id
    WHERE p.action IN ('create','edit') LIMIT 1;
  SELECT pr.user_id, pr.tenant_id INTO u, te FROM public.profiles pr
    WHERE pr.user_id <> other AND pr.tenant_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM public.platform_admins x WHERE x.user_id = pr.user_id)
      AND NOT EXISTS (SELECT 1 FROM public.user_role_assignments a JOIN public.role_permissions rp ON rp.role_id = a.role_id
        JOIN public.permissions p ON p.id = rp.permission_id WHERE a.user_id = pr.user_id AND p.code IN ('clients.edit','clients.administer'))
    LIMIT 1;
  IF u IS NULL OR other IS NULL THEN RAISE EXCEPTION 'No regression accounts'; END IF;
  PERFORM set_config('request.jwt.claim.sub', other::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  IF NOT public.can_write_module(other, m) THEN RAISE EXCEPTION 'Own write access lost'; END IF;
  PERFORM set_config('request.jwt.claim.sub', u::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  IF public.can_write_module(other, m) THEN RAISE EXCEPTION 'Other user write access disclosed'; END IF;

  -- A creator without activation rights gets an inactive client.
  SELECT country_id INTO co FROM public.tenant_countries WHERE tenant_id = te LIMIT 1;
  INSERT INTO public.clients(tenant_id, country_id, user_id, name, is_active) VALUES (te, co, u, 'ZZ regression client', true)
    RETURNING id, is_active INTO cid, active;
  IF active THEN RAISE EXCEPTION 'Client created active without activation right'; END IF;
  BEGIN
    UPDATE public.clients SET is_active = true WHERE id = cid;
    RAISE EXCEPTION 'Activation accepted' USING ERRCODE = 'Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Droit requis%' THEN RAISE; END IF; END;

  -- Approval covers routes: changing a path drops it; push jobs are refused.
  SELECT user_id INTO adm FROM public.platform_admins LIMIT 1;
  PERFORM set_config('request.jwt.claim.sub', adm::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  conn := (public.integration_action('create', NULL, jsonb_build_object('tenant_id', te, 'category', 'erp', 'provider', 'generic_rest', 'name', 'ZZ regression',
    'config', '{"base_url":"https://example.com","auth":"none","test_path":"/health","pull_path":"/sales"}'::jsonb))->>'id')::uuid;
  BEGIN
    PERFORM public.integration_action('approve_destination', conn, '{"host":"example.com","routes":{"test_path":"/health","pull_path":"/other"}}');
    RAISE EXCEPTION 'Stale routes approved' USING ERRCODE = 'Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Les chemins ont changé%' THEN RAISE; END IF; END;
  PERFORM public.integration_action('approve_destination', conn, '{"host":"example.com","routes":{"test_path":"/health","pull_path":"/sales"}}');
  PERFORM public.integration_action('enqueue', conn, '{"job_type":"test","params":{"payload":{"x":1}}}');
  IF EXISTS (SELECT 1 FROM public.integration_sync_jobs WHERE connector_id = conn AND params <> '{}'::jsonb) THEN RAISE EXCEPTION 'Caller payload stored'; END IF;
  BEGIN
    PERFORM public.integration_action('enqueue', conn, '{"job_type":"push"}');
    RAISE EXCEPTION 'Push accepted' USING ERRCODE = 'Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Type de job invalide%' THEN RAISE; END IF; END;
  PERFORM public.integration_action('update', conn, '{"config":{"base_url":"https://example.com","auth":"none","test_path":"/health","pull_path":"/admin"}}');
  IF EXISTS (SELECT 1 FROM public.integration_connectors WHERE id = conn AND (approved_host IS NOT NULL OR approved_routes IS NOT NULL)) THEN
    RAISE EXCEPTION 'Approval kept after route change';
  END IF;
  BEGIN
    PERFORM public.integration_action('enqueue', conn, '{"job_type":"pull","idempotency_key":"zz"}');
    RAISE EXCEPTION 'Unapproved route enqueued' USING ERRCODE = 'Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Destination non approuvée%' THEN RAISE; END IF; END;
  IF public.integration_routes('{"pull_path":"/a/../b"}') IS NOT NULL THEN RAISE EXCEPTION 'Unsafe path accepted'; END IF;
  RAISE EXCEPTION 'rollback' USING ERRCODE = 'Z0001';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN RAISE NOTICE 'PASS'; END;
END $tests$;
