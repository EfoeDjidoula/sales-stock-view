-- A user may be attached to several companies. The live access tables (profiles.tenant_id, user_role_assignments,
-- user_country_access, station_assignments, user_roles) always hold ONLY the company the user is working in;
-- the rights for the other companies are parked here and swapped in by workspace_switch.
CREATE TABLE IF NOT EXISTS public.user_tenant_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  role_id uuid REFERENCES public.roles(id) ON DELETE SET NULL,
  country_ids uuid[] NOT NULL DEFAULT '{}',
  station_ids uuid[] NOT NULL DEFAULT '{}',
  default_country_id uuid,
  is_home boolean NOT NULL DEFAULT false,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, tenant_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS user_tenant_memberships_one_home ON public.user_tenant_memberships (user_id) WHERE is_home;
CREATE INDEX IF NOT EXISTS user_tenant_memberships_tenant_idx ON public.user_tenant_memberships (tenant_id);
CREATE INDEX IF NOT EXISTS user_tenant_memberships_role_idx ON public.user_tenant_memberships (role_id);
GRANT SELECT ON public.user_tenant_memberships TO authenticated;
GRANT ALL ON public.user_tenant_memberships TO service_role;
ALTER TABLE public.user_tenant_memberships ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own or platform memberships" ON public.user_tenant_memberships;
CREATE POLICY "Own or platform memberships" ON public.user_tenant_memberships FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_platform_admin((SELECT auth.uid()))));

-- Guards that must let the audited swap through (flag is transaction-local, set only by workspace_apply_internal).
CREATE OR REPLACE FUNCTION public.protect_profile_scope()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR public.is_platform_admin(auth.uid()) THEN RETURN NEW; END IF;
  IF current_setting('lumatek.workspace_switch', true) = '1' THEN RETURN NEW; END IF;
  IF OLD.user_id = auth.uid() AND OLD.is_active IS NOT TRUE THEN
    RAISE EXCEPTION 'Compte désactivé : modification du profil non autorisée';
  END IF;
  IF (NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
      OR NEW.country_id IS DISTINCT FROM OLD.country_id
      OR NEW.is_active IS DISTINCT FROM OLD.is_active)
     AND NOT (public.has_permission(auth.uid(), 'users.administer') AND NEW.user_id <> auth.uid()
              AND NEW.tenant_id = OLD.tenant_id) THEN
    RAISE EXCEPTION 'Modification du rattachement société/pays/statut non autorisée';
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.rbac_self_escalation_guard()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r record; uid uuid := auth.uid();
BEGIN
  IF uid IS NULL OR public.is_platform_admin(uid)
     OR (TG_TABLE_NAME = 'user_role_assignments' AND current_setting('lumatek.workspace_switch', true) = '1') THEN
    RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
  END IF;
  IF TG_TABLE_NAME = 'user_role_assignments' THEN
    IF (TG_OP <> 'INSERT' AND OLD.user_id = uid) OR (TG_OP <> 'DELETE' AND NEW.user_id = uid) THEN
      RAISE EXCEPTION 'Vous ne pouvez pas modifier vos propres rôles : demandez à un autre administrateur';
    END IF;
    IF TG_OP <> 'DELETE' AND EXISTS (
      SELECT 1 FROM public.role_permissions rp
      WHERE rp.role_id = NEW.role_id AND NOT EXISTS (
        SELECT 1 FROM public.user_role_assignments a JOIN public.role_permissions mine ON mine.role_id = a.role_id
        WHERE a.user_id = uid AND mine.permission_id = rp.permission_id)) THEN
      RAISE EXCEPTION 'Vous ne pouvez pas attribuer un rôle contenant des permissions que vous ne détenez pas';
    END IF;
  ELSE
    r := CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
    IF EXISTS (SELECT 1 FROM public.user_role_assignments a WHERE a.user_id = uid AND a.role_id = r.role_id) THEN
      RAISE EXCEPTION 'Vous ne pouvez pas modifier les permissions d''un rôle que vous détenez';
    END IF;
    IF TG_OP <> 'DELETE' AND NOT EXISTS (
      SELECT 1 FROM public.user_role_assignments a JOIN public.role_permissions rp ON rp.role_id = a.role_id
      WHERE a.user_id = uid AND rp.permission_id = NEW.permission_id) THEN
      RAISE EXCEPTION 'Vous ne pouvez pas accorder une permission que vous ne détenez pas';
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $function$;

-- The seat of a multi-company user is counted when the super admin attaches them, not at each switch.
CREATE OR REPLACE FUNCTION public.enforce_license_limits()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE lim record; cnt integer;
BEGIN
  IF NEW.tenant_id IS NULL THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'profiles' AND current_setting('lumatek.workspace_switch', true) = '1' THEN RETURN NEW; END IF;
  SELECT * INTO lim FROM public.tenant_license_limits(NEW.tenant_id);
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'profiles' THEN
    IF NOT NEW.is_active OR (TG_OP = 'UPDATE' AND OLD.is_active AND OLD.tenant_id = NEW.tenant_id) THEN RETURN NEW; END IF;
    IF lim.max_users IS NOT NULL THEN
      SELECT count(*) INTO cnt FROM public.profiles WHERE tenant_id = NEW.tenant_id AND is_active AND id <> NEW.id;
      IF cnt >= lim.max_users THEN RAISE EXCEPTION 'Limite de licence atteinte : % utilisateur(s) actif(s) maximum', lim.max_users USING ERRCODE = 'check_violation'; END IF;
    END IF;
  ELSIF TG_TABLE_NAME = 'tenant_countries' THEN
    IF NOT NEW.is_active OR (TG_OP = 'UPDATE' AND OLD.is_active) THEN RETURN NEW; END IF;
    IF lim.max_countries IS NOT NULL THEN
      SELECT count(*) INTO cnt FROM public.tenant_countries WHERE tenant_id = NEW.tenant_id AND is_active AND id <> NEW.id;
      IF cnt >= lim.max_countries THEN RAISE EXCEPTION 'Limite de licence atteinte : % pays maximum', lim.max_countries USING ERRCODE = 'check_violation'; END IF;
    END IF;
  ELSIF TG_TABLE_NAME = 'stations' THEN
    IF TG_OP = 'UPDATE' AND OLD.tenant_id = NEW.tenant_id THEN RETURN NEW; END IF;
    IF lim.max_stations IS NOT NULL THEN
      SELECT count(*) INTO cnt FROM public.stations WHERE tenant_id = NEW.tenant_id AND id <> NEW.id;
      IF cnt >= lim.max_stations THEN RAISE EXCEPTION 'Limite de licence atteinte : % station(s) maximum', lim.max_stations USING ERRCODE = 'check_violation'; END IF;
    END IF;
  END IF;
  RETURN NEW;
END $function$;

-- Parks the live rights of the company the user is currently in (when that company has a membership row).
CREATE OR REPLACE FUNCTION public.workspace_snapshot_internal(_user uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE t uuid; c uuid;
BEGIN
  SELECT tenant_id, country_id INTO t, c FROM public.profiles WHERE user_id = _user;
  IF t IS NULL THEN RETURN; END IF;
  UPDATE public.user_tenant_memberships m SET
    role_id = (SELECT a.role_id FROM public.user_role_assignments a WHERE a.user_id = _user AND a.tenant_id = t LIMIT 1),
    country_ids = COALESCE((SELECT array_agg(u.country_id) FROM public.user_country_access u WHERE u.user_id = _user AND u.tenant_id = t), '{}'),
    station_ids = COALESCE((SELECT array_agg(sa.station_id) FROM public.station_assignments sa JOIN public.stations s ON s.id = sa.station_id
                             WHERE sa.user_id = _user AND s.tenant_id = t), '{}'),
    default_country_id = c, updated_at = now()
  WHERE m.user_id = _user AND m.tenant_id = t;
END $function$;

-- Swaps the live rights to the parked rights of _tenant. Callers have already authorised the move.
CREATE OR REPLACE FUNCTION public.workspace_apply_internal(_user uuid, _tenant uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE m public.user_tenant_memberships; countries uuid[]; dc uuid;
BEGIN
  SELECT * INTO m FROM public.user_tenant_memberships WHERE user_id = _user AND tenant_id = _tenant FOR UPDATE;
  IF m.id IS NULL THEN RAISE EXCEPTION 'Société non rattachée à ce compte' USING ERRCODE = '42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = _tenant AND status = 'active') THEN RAISE EXCEPTION 'Société inactive'; END IF;
  IF m.role_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.roles r WHERE r.id = m.role_id AND (r.tenant_id IS NULL OR r.tenant_id = _tenant)) THEN
    RAISE EXCEPTION 'Aucun rôle valide pour cette société : contactez le super administrateur';
  END IF;
  SELECT COALESCE(array_agg(tc.country_id ORDER BY tc.is_default DESC, tc.country_id), '{}') INTO countries
    FROM public.tenant_countries tc WHERE tc.tenant_id = _tenant AND tc.is_active AND tc.country_id = ANY(m.country_ids);
  IF cardinality(countries) = 0 THEN RAISE EXCEPTION 'Aucun pays autorisé pour cette société : contactez le super administrateur'; END IF;
  dc := CASE WHEN m.default_country_id = ANY(countries) THEN m.default_country_id ELSE countries[1] END;

  PERFORM public.workspace_snapshot_internal(_user);
  PERFORM set_config('lumatek.workspace_switch', '1', true);
  DELETE FROM public.user_role_assignments WHERE user_id = _user;
  DELETE FROM public.user_country_access WHERE user_id = _user;
  DELETE FROM public.station_assignments WHERE user_id = _user;
  DELETE FROM public.user_roles WHERE user_id = _user;
  UPDATE public.profiles SET tenant_id = _tenant, country_id = dc WHERE user_id = _user;
  INSERT INTO public.user_role_assignments(user_id, tenant_id, role_id) VALUES (_user, _tenant, m.role_id);
  INSERT INTO public.user_roles(user_id, role) VALUES (_user, public.rbac_legacy_role(m.role_id));
  INSERT INTO public.user_country_access(user_id, tenant_id, country_id) SELECT _user, _tenant, c FROM unnest(countries) c;
  INSERT INTO public.station_assignments(user_id, station_id)
    SELECT _user, s.id FROM public.stations s WHERE s.id = ANY(m.station_ids) AND s.tenant_id = _tenant AND s.country_id = ANY(countries);
  PERFORM set_config('lumatek.workspace_switch', '', true);
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('lumatek.workspace_switch', '', true);
  RAISE;
END $function$;

-- The signed-in user moves to another company they are attached to.
CREATE OR REPLACE FUNCTION public.workspace_switch(_tenant uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); p public.profiles;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Non authentifié' USING ERRCODE = '42501'; END IF;
  SELECT * INTO p FROM public.profiles WHERE user_id = uid FOR UPDATE;
  IF p.id IS NULL OR p.is_active IS NOT TRUE THEN RAISE EXCEPTION 'Compte inactif' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.b2b_portal_users bp WHERE bp.user_id = uid) THEN RAISE EXCEPTION 'Compte client : changement de société impossible' USING ERRCODE = '42501'; END IF;
  IF p.tenant_id = _tenant THEN RETURN; END IF;
  PERFORM public.workspace_apply_internal(uid, _tenant);
  PERFORM public.audit_business_event('workspace_switched', 'users', 'user', uid::text, NULL,
    jsonb_build_object('from', p.tenant_id, 'to', _tenant), NULL);
END $function$;

-- Super admin only: attach an existing user to another company with a role, countries and optional stations.
CREATE OR REPLACE FUNCTION public.workspace_attach_user(_user uuid, _tenant uuid, _role uuid, _countries uuid[], _stations uuid[] DEFAULT '{}')
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE p public.profiles; lim record; cnt integer; c uuid; s uuid; is_new boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Rattachement à une autre société réservé au super administrateur' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO p FROM public.profiles WHERE user_id = _user FOR UPDATE;
  IF p.id IS NULL OR p.tenant_id IS NULL THEN RAISE EXCEPTION 'Utilisateur introuvable ou sans société'; END IF;
  IF public.is_platform_admin(_user) THEN RAISE EXCEPTION 'Un super administrateur a déjà accès à toutes les sociétés'; END IF;
  IF EXISTS (SELECT 1 FROM public.b2b_portal_users bp WHERE bp.user_id = _user) THEN RAISE EXCEPTION 'Un compte client ne peut pas être rattaché à une société'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = _tenant AND status = 'active') THEN RAISE EXCEPTION 'Société inactive ou introuvable'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.roles r WHERE r.id = _role AND (r.tenant_id IS NULL OR r.tenant_id = _tenant)) THEN RAISE EXCEPTION 'Rôle hors de cette société'; END IF;
  IF cardinality(COALESCE(_countries, '{}')) = 0 THEN RAISE EXCEPTION 'Choisissez au moins un pays autorisé'; END IF;
  FOREACH c IN ARRAY _countries LOOP
    IF NOT EXISTS (SELECT 1 FROM public.tenant_countries WHERE tenant_id = _tenant AND country_id = c AND is_active) THEN RAISE EXCEPTION 'Pays non attribué à cette société'; END IF;
  END LOOP;
  FOREACH s IN ARRAY COALESCE(_stations, '{}') LOOP
    IF NOT EXISTS (SELECT 1 FROM public.stations WHERE id = s AND tenant_id = _tenant AND country_id = ANY(_countries)) THEN RAISE EXCEPTION 'Station hors de cette société ou des pays choisis'; END IF;
  END LOOP;

  -- The company the user is working in right now is edited live.
  IF p.tenant_id = _tenant THEN
    PERFORM public.rbac_save_user_access(_user, _role, _countries, COALESCE(_stations, '{}'));
    PERFORM public.workspace_snapshot_internal(_user);
    RETURN;
  END IF;

  is_new := NOT EXISTS (SELECT 1 FROM public.user_tenant_memberships WHERE user_id = _user AND tenant_id = _tenant);
  IF is_new THEN
    SELECT * INTO lim FROM public.tenant_license_limits(_tenant);
    IF FOUND AND lim.max_users IS NOT NULL THEN
      SELECT (SELECT count(*) FROM public.profiles WHERE tenant_id = _tenant AND is_active)
           + (SELECT count(*) FROM public.user_tenant_memberships m JOIN public.profiles q ON q.user_id = m.user_id
               WHERE m.tenant_id = _tenant AND q.is_active AND q.tenant_id <> _tenant) INTO cnt;
      IF cnt >= lim.max_users THEN RAISE EXCEPTION 'Limite de licence atteinte : % utilisateur(s) actif(s) maximum', lim.max_users USING ERRCODE = 'check_violation'; END IF;
    END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.user_tenant_memberships WHERE user_id = _user) THEN
    INSERT INTO public.user_tenant_memberships(user_id, tenant_id, is_home, created_by) VALUES (_user, p.tenant_id, true, auth.uid());
    PERFORM public.workspace_snapshot_internal(_user);
  END IF;
  INSERT INTO public.user_tenant_memberships(user_id, tenant_id, role_id, country_ids, station_ids, created_by)
  VALUES (_user, _tenant, _role, _countries, COALESCE(_stations, '{}'), auth.uid())
  ON CONFLICT (user_id, tenant_id) DO UPDATE SET role_id = EXCLUDED.role_id, country_ids = EXCLUDED.country_ids,
    station_ids = EXCLUDED.station_ids, updated_at = now();
  PERFORM public.audit_business_event('workspace_attached', 'users', 'user', _user::text, NULL,
    jsonb_build_object('tenant', _tenant, 'role', _role, 'countries', _countries, 'stations', _stations), NULL);
END $function$;

-- Super admin only: remove a secondary company from a user (never the original one).
CREATE OR REPLACE FUNCTION public.workspace_detach_user(_user uuid, _tenant uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE p public.profiles; m public.user_tenant_memberships; home uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Détachement réservé au super administrateur' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO p FROM public.profiles WHERE user_id = _user FOR UPDATE;
  SELECT * INTO m FROM public.user_tenant_memberships WHERE user_id = _user AND tenant_id = _tenant;
  IF m.id IS NULL THEN RAISE EXCEPTION 'Ce compte n''est pas rattaché à cette société'; END IF;
  IF m.is_home THEN RAISE EXCEPTION 'La société d''origine du compte ne peut pas être détachée'; END IF;
  IF p.tenant_id = _tenant THEN
    SELECT tenant_id INTO home FROM public.user_tenant_memberships WHERE user_id = _user AND is_home;
    PERFORM public.workspace_apply_internal(_user, home);
  END IF;
  DELETE FROM public.user_tenant_memberships WHERE id = m.id;
  IF NOT EXISTS (SELECT 1 FROM public.user_tenant_memberships WHERE user_id = _user AND NOT is_home) THEN
    DELETE FROM public.user_tenant_memberships WHERE user_id = _user;
  END IF;
  PERFORM public.audit_business_event('workspace_detached', 'users', 'user', _user::text, NULL, jsonb_build_object('tenant', _tenant), NULL);
END $function$;

-- Companies the signed-in user can move between.
CREATE OR REPLACE FUNCTION public.my_workspaces()
 RETURNS TABLE(tenant_id uuid, name text, trade_name text, code text, is_home boolean, is_current boolean)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT t.id, t.name, t.trade_name, t.code, m.is_home, t.id = p.tenant_id
  FROM public.user_tenant_memberships m
  JOIN public.tenants t ON t.id = m.tenant_id AND t.status = 'active'
  JOIN public.profiles p ON p.user_id = m.user_id AND COALESCE(p.is_active, true)
  WHERE m.user_id = auth.uid()
  ORDER BY m.is_home DESC, t.name
$function$;

-- Super admin view of one user's companies; the company in use shows its live rights.
CREATE OR REPLACE FUNCTION public.user_workspaces(_user uuid)
 RETURNS TABLE(tenant_id uuid, tenant_name text, is_home boolean, is_current boolean, role_id uuid, role_name text,
               country_ids uuid[], country_names text[], station_ids uuid[])
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  WITH base AS (
    SELECT m.tenant_id, t.name AS tenant_name, m.is_home, (p.tenant_id = m.tenant_id) AS is_current,
      CASE WHEN p.tenant_id = m.tenant_id THEN (SELECT a.role_id FROM public.user_role_assignments a WHERE a.user_id = _user AND a.tenant_id = m.tenant_id LIMIT 1) ELSE m.role_id END AS role_id,
      CASE WHEN p.tenant_id = m.tenant_id THEN COALESCE((SELECT array_agg(u.country_id) FROM public.user_country_access u WHERE u.user_id = _user AND u.tenant_id = m.tenant_id), '{}') ELSE m.country_ids END AS country_ids,
      CASE WHEN p.tenant_id = m.tenant_id THEN COALESCE((SELECT array_agg(sa.station_id) FROM public.station_assignments sa JOIN public.stations s ON s.id = sa.station_id WHERE sa.user_id = _user AND s.tenant_id = m.tenant_id), '{}') ELSE m.station_ids END AS station_ids
    FROM public.user_tenant_memberships m
    JOIN public.tenants t ON t.id = m.tenant_id
    JOIN public.profiles p ON p.user_id = m.user_id
    WHERE m.user_id = _user AND auth.uid() IS NOT NULL AND public.is_platform_admin(auth.uid())
  )
  SELECT b.tenant_id, b.tenant_name, b.is_home, b.is_current, b.role_id,
    (SELECT r.name FROM public.roles r WHERE r.id = b.role_id),
    b.country_ids,
    COALESCE((SELECT array_agg(c.name ORDER BY c.name) FROM public.countries c WHERE c.id = ANY(b.country_ids)), '{}'),
    b.station_ids
  FROM base b ORDER BY b.is_home DESC, b.tenant_name
$function$;

-- Names stay readable in a company's history while a multi-company colleague works elsewhere.
CREATE OR REPLACE FUNCTION public.tenant_member_names(_tenant uuid)
 RETURNS TABLE(user_id uuid, full_name text, is_active boolean)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT p.user_id, p.full_name, p.is_active FROM public.profiles p
  WHERE (p.tenant_id = _tenant OR EXISTS (SELECT 1 FROM public.user_tenant_memberships m WHERE m.user_id = p.user_id AND m.tenant_id = _tenant))
    AND auth.uid() IS NOT NULL
    AND (public.is_platform_admin(auth.uid()) OR public.get_user_tenant(auth.uid()) = _tenant)
  ORDER BY p.full_name $function$;

CREATE OR REPLACE FUNCTION public.workspace_membership_cleanup()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ BEGIN DELETE FROM public.user_tenant_memberships WHERE user_id = OLD.user_id; RETURN OLD; END $function$;
DROP TRIGGER IF EXISTS workspace_membership_cleanup ON public.profiles;
CREATE TRIGGER workspace_membership_cleanup AFTER DELETE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.workspace_membership_cleanup();

REVOKE EXECUTE ON FUNCTION public.workspace_snapshot_internal(uuid), public.workspace_apply_internal(uuid, uuid), public.workspace_membership_cleanup()
  FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.workspace_switch(uuid), public.workspace_attach_user(uuid, uuid, uuid, uuid[], uuid[]),
  public.workspace_detach_user(uuid, uuid), public.my_workspaces(), public.user_workspaces(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.workspace_switch(uuid), public.workspace_attach_user(uuid, uuid, uuid, uuid[], uuid[]),
  public.workspace_detach_user(uuid, uuid), public.my_workspaces(), public.user_workspaces(uuid) TO authenticated, service_role;
