CREATE TABLE public.webhook_allowed_hosts (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  host text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, host),
  CHECK (
    host = lower(host)
    AND host ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'
  )
);
COMMENT ON TABLE public.webhook_allowed_hosts IS 'Destinations webhook approuvées par LUMATEK; écriture réservée au service serveur.';
GRANT SELECT ON public.webhook_allowed_hosts TO authenticated;
GRANT ALL ON public.webhook_allowed_hosts TO service_role;
ALTER TABLE public.webhook_allowed_hosts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "webhook allowed hosts platform read"
ON public.webhook_allowed_hosts FOR SELECT TO authenticated
USING (public.is_platform_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.webhook_create(_tenant uuid, _name text, _url text, _events text[], _countries uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE s text; nid uuid; v_host text;
  allowed text[] := ARRAY['closure.validated','closure.reopened','supply.received','stock.movement','fraud.alert','webhook.test'];
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'Accès refusé'; END IF;
  v_host := lower(substring(trim(coalesce(_url, '')) from '^https://([^/:?#@]+)(?::443)?(?:[/?#]|$)'));
  IF v_host IS NULL THEN RAISE EXCEPTION 'URL https valide requise, sans identifiants ni port non standard'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.webhook_allowed_hosts h
    WHERE h.tenant_id = _tenant AND h.host = v_host
  ) THEN
    RAISE EXCEPTION 'Domaine non autorisé pour ce client ; demandez son approbation à LUMATEK';
  END IF;
  IF _events IS NULL OR cardinality(_events)=0 OR NOT (_events <@ allowed) THEN RAISE EXCEPTION 'Événements invalides'; END IF;
  IF _countries IS NULL OR cardinality(_countries)=0 THEN RAISE EXCEPTION 'Au moins un pays requis'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(_countries) c WHERE NOT EXISTS (SELECT 1 FROM tenant_countries tc WHERE tc.tenant_id=_tenant AND tc.country_id=c AND tc.is_active)) THEN RAISE EXCEPTION 'Pays non actif pour ce client'; END IF;
  s := 'whsec_' || encode(gen_random_bytes(24),'hex');
  INSERT INTO webhook_endpoints(tenant_id,name,url,events,allowed_countries,secret,created_by) VALUES (_tenant,trim(_name),trim(_url),_events,_countries,s,auth.uid()) RETURNING id INTO nid;
  PERFORM public.log_audit_event('webhook.create','api_hub','webhook',nid::text,NULL,jsonb_build_object('tenant',_tenant,'url',trim(_url),'events',_events),NULL);
  RETURN jsonb_build_object('id',nid,'secret',s);
END $$;
REVOKE ALL ON FUNCTION public.webhook_create(uuid,text,text,text[],uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.webhook_create(uuid,text,text,text[],uuid[]) TO authenticated;