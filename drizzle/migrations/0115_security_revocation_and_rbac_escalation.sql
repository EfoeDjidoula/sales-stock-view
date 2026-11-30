CREATE OR REPLACE FUNCTION public.get_user_tenant(_user_id uuid)
 RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT p.tenant_id
  FROM public.profiles p
  WHERE p.user_id = _user_id
    AND COALESCE(p.is_active, true)
    AND NOT EXISTS (SELECT 1 FROM public.b2b_portal_users bp WHERE bp.user_id = p.user_id)
    AND (
      auth.uid() IS NULL
      OR _user_id = auth.uid()
      OR EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid())
      OR p.tenant_id = (SELECT me.tenant_id FROM public.profiles me WHERE me.user_id = auth.uid() AND COALESCE(me.is_active, true) LIMIT 1)
    )
  LIMIT 1
$function$;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = _user_id AND ur.role = _role)
  AND NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.user_id = _user_id AND pr.is_active = false)
  AND (
    auth.uid() IS NULL
    OR _user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid())
    OR (
      EXISTS (SELECT 1 FROM public.user_roles me WHERE me.user_id = auth.uid() AND me.role = 'admin'::app_role)
      AND EXISTS (SELECT 1 FROM public.profiles a JOIN public.profiles b ON a.tenant_id = b.tenant_id
        WHERE a.user_id = auth.uid() AND b.user_id = _user_id AND a.tenant_id IS NOT NULL)
    )
  )
$function$;

CREATE OR REPLACE FUNCTION public.can_access_tenant_country(_user_id uuid, _tenant_id uuid, _country_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (
    auth.uid() IS NULL OR _user_id = auth.uid()
    OR public.is_platform_admin(auth.uid())
    OR (public.has_permission(auth.uid(), 'users.administer') AND public.shares_tenant_with(auth.uid(), _user_id))
  ) AND (
    public.is_platform_admin(_user_id)
    OR (
      public.can_access_tenant(_user_id, _tenant_id)
      AND (
        _country_id IS NULL
        OR (
          EXISTS (SELECT 1 FROM public.tenant_countries tc WHERE tc.tenant_id = _tenant_id AND tc.country_id = _country_id AND tc.is_active)
          AND (
            NOT EXISTS (SELECT 1 FROM public.user_country_access u WHERE u.user_id = _user_id)
            OR EXISTS (SELECT 1 FROM public.user_country_access u WHERE u.user_id = _user_id AND u.country_id = _country_id)
          )
        )
      )
    )
  )
$function$;

-- RBAC: no granting of permissions the caller does not hold
CREATE OR REPLACE FUNCTION public.rbac_save_role_permissions(_role uuid, _permission_ids uuid[])
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE r public.roles; ids uuid[]:=COALESCE(_permission_ids,'{}'); old_ids uuid[]; BEGIN
PERFORM public.rbac_require_permission('users.administer'); SELECT * INTO r FROM public.roles WHERE id=_role FOR UPDATE;
IF r.id IS NULL OR r.is_system OR r.tenant_id IS NULL OR (NOT public.is_platform_admin(auth.uid()) AND r.tenant_id IS DISTINCT FROM public.get_user_tenant(auth.uid())) THEN RAISE EXCEPTION 'Dupliquez le modèle fourni dans votre société'; END IF;
IF EXISTS(SELECT 1 FROM unnest(ids) id WHERE NOT EXISTS(SELECT 1 FROM public.permissions p WHERE p.id=id)) THEN RAISE EXCEPTION 'Permission inconnue'; END IF;
IF EXISTS(SELECT 1 FROM public.permissions p WHERE p.id=ANY(ids) AND cardinality(p.prerequisites)>0 AND NOT EXISTS(SELECT 1 FROM public.permissions parent WHERE parent.id=ANY(ids) AND parent.code=ANY(p.prerequisites))) THEN RAISE EXCEPTION 'Un droit commun requis manque'; END IF;
IF EXISTS(SELECT 1 FROM public.user_role_assignments WHERE user_id=auth.uid() AND role_id=_role) AND NOT EXISTS(SELECT 1 FROM public.permissions WHERE id=ANY(ids) AND code='users.administer') THEN RAISE EXCEPTION 'Vous ne pouvez pas retirer votre propre droit d’administration'; END IF;
SELECT COALESCE(array_agg(permission_id),'{}') INTO old_ids FROM public.role_permissions WHERE role_id=_role;
IF NOT public.is_platform_admin(auth.uid()) THEN
  IF EXISTS(SELECT 1 FROM public.user_role_assignments WHERE user_id=auth.uid() AND role_id=_role)
     AND EXISTS(SELECT 1 FROM unnest(ids) id WHERE NOT (id = ANY(old_ids))) THEN
    RAISE EXCEPTION 'Vous ne pouvez pas ajouter de droits à votre propre profil';
  END IF;
  IF EXISTS(SELECT 1 FROM public.permissions p WHERE p.id=ANY(ids) AND NOT (p.id=ANY(old_ids))
     AND NOT public.has_permission(auth.uid(), p.code)) THEN
    RAISE EXCEPTION 'Vous ne pouvez pas accorder un droit que vous ne possédez pas';
  END IF;
END IF;
DELETE FROM public.role_permissions WHERE role_id=_role AND NOT(permission_id=ANY(ids)); INSERT INTO public.role_permissions(role_id,permission_id) SELECT DISTINCT _role,id FROM unnest(ids) id ON CONFLICT DO NOTHING;
PERFORM public.audit_business_event('permissions_updated','users','role',_role::text,NULL,jsonb_build_object('before',old_ids,'after',ids),NULL); END $function$;

CREATE OR REPLACE FUNCTION public.rbac_assign_role(_user uuid, _role uuid DEFAULT NULL::uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE t uuid; r public.roles; BEGIN
PERFORM public.rbac_require_permission('users.administer'); SELECT tenant_id INTO t FROM public.profiles WHERE user_id=_user FOR UPDATE;
IF t IS NULL OR (NOT public.is_platform_admin(auth.uid()) AND t IS DISTINCT FROM public.get_user_tenant(auth.uid())) THEN RAISE EXCEPTION 'Utilisateur hors de votre société'; END IF;
IF _role IS NOT NULL THEN SELECT * INTO r FROM public.roles WHERE id=_role; IF r.id IS NULL OR (r.tenant_id IS NOT NULL AND r.tenant_id<>t) THEN RAISE EXCEPTION 'Profil hors de votre société'; END IF; END IF;
IF _user=auth.uid() AND (_role IS NULL OR NOT EXISTS(SELECT 1 FROM public.role_permissions rp JOIN public.permissions p ON p.id=rp.permission_id WHERE rp.role_id=_role AND p.code='users.administer')) THEN RAISE EXCEPTION 'Vous ne pouvez pas retirer votre propre administration'; END IF;
IF _role IS NOT NULL AND NOT public.is_platform_admin(auth.uid()) AND EXISTS(
  SELECT 1 FROM public.role_permissions rp JOIN public.permissions p ON p.id=rp.permission_id
  WHERE rp.role_id=_role AND NOT public.has_permission(auth.uid(), p.code)) THEN
  RAISE EXCEPTION 'Ce profil contient des droits que vous ne possédez pas';
END IF;
DELETE FROM public.user_role_assignments WHERE user_id=_user AND tenant_id=t;
IF _role IS NULL THEN DELETE FROM public.user_roles WHERE user_id=_user; ELSE INSERT INTO public.user_role_assignments(user_id,tenant_id,role_id) VALUES(_user,t,_role); DELETE FROM public.user_roles WHERE user_id=_user; INSERT INTO public.user_roles(user_id,role) VALUES(_user,public.rbac_legacy_role(_role)); END IF;
PERFORM public.audit_business_event('role_assigned','users','user',_user::text,NULL,jsonb_build_object('role',_role),NULL); END $function$;

-- Clients: activation status changes require clients.edit
CREATE OR REPLACE FUNCTION public.clients_active_guard()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ BEGIN
  IF NEW.is_active IS DISTINCT FROM OLD.is_active AND auth.uid() IS NOT NULL
     AND NOT public.is_platform_admin(auth.uid())
     AND NOT public.has_permission(auth.uid(), 'clients.edit')
     AND NOT public.has_permission(auth.uid(), 'clients.administer') THEN
    RAISE EXCEPTION 'Droit requis pour activer ou désactiver un client';
  END IF;
  RETURN NEW;
END $function$;
REVOKE EXECUTE ON FUNCTION public.clients_active_guard() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS clients_active_guard ON public.clients;
CREATE TRIGGER clients_active_guard BEFORE UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION public.clients_active_guard();