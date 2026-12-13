CREATE OR REPLACE FUNCTION public.hse_inspection_four_eyes()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.status = 'validated' AND OLD.status IS DISTINCT FROM 'validated'
     AND (NEW.validated_by = OLD.submitted_by OR NEW.validated_by = OLD.created_by) THEN
    RAISE EXCEPTION 'L''inspection doit être validée par une autre personne que son auteur';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS hse_inspection_four_eyes ON public.hse_inspections;
CREATE TRIGGER hse_inspection_four_eyes BEFORE UPDATE ON public.hse_inspections
  FOR EACH ROW EXECUTE FUNCTION public.hse_inspection_four_eyes();

CREATE OR REPLACE FUNCTION public.rbac_save_user_access(_user uuid, _role uuid, _countries uuid[], _stations uuid[])
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE t uuid; c uuid; s uuid; BEGIN
PERFORM public.rbac_require_permission('users.administer'); SELECT tenant_id INTO t FROM public.profiles WHERE user_id=_user FOR UPDATE;
IF t IS NULL OR (NOT public.is_platform_admin(auth.uid()) AND t IS DISTINCT FROM public.get_user_tenant(auth.uid())) THEN RAISE EXCEPTION 'Utilisateur hors de votre société'; END IF;
IF cardinality(COALESCE(_countries,'{}'))=0 THEN RAISE EXCEPTION 'Choisissez au moins un pays autorisé'; END IF;
IF cardinality(COALESCE(_stations,'{}'))=0 AND EXISTS (SELECT 1 FROM public.station_assignments WHERE user_id=_user) THEN
  RAISE EXCEPTION 'Retirer toutes les stations élargirait l''accès à tout le réseau : cochez explicitement les stations autorisées';
END IF;
FOREACH c IN ARRAY _countries LOOP IF NOT EXISTS(SELECT 1 FROM public.tenant_countries WHERE tenant_id=t AND country_id=c AND is_active) OR NOT public.can_access_tenant_country(auth.uid(),t,c) THEN RAISE EXCEPTION 'Pays non autorisé'; END IF; END LOOP;
FOREACH s IN ARRAY COALESCE(_stations,'{}') LOOP IF NOT EXISTS(SELECT 1 FROM public.stations WHERE id=s AND tenant_id=t AND country_id=ANY(_countries)) OR NOT public.station_in_my_scope(s) THEN RAISE EXCEPTION 'Station non autorisée'; END IF; END LOOP;
PERFORM public.rbac_assign_role(_user,_role);
DELETE FROM public.user_country_access WHERE user_id=_user AND tenant_id=t;
INSERT INTO public.user_country_access(user_id,tenant_id,country_id) SELECT DISTINCT _user,t,country FROM unnest(_countries) country;
DELETE FROM public.station_assignments WHERE user_id=_user;
INSERT INTO public.station_assignments(user_id,station_id) SELECT DISTINCT _user,station FROM unnest(COALESCE(_stations,'{}')) station;
PERFORM public.audit_business_event('user_access_updated','users','user',_user::text,NULL,jsonb_build_object('role',_role,'countries',_countries,'stations',_stations),NULL);
END $function$;