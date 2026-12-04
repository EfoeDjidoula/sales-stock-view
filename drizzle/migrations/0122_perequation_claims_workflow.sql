ALTER TABLE public.perequation_entries DROP CONSTRAINT perequation_entries_status_check;
ALTER TABLE public.perequation_entries ADD CONSTRAINT perequation_entries_status_check CHECK (status = ANY (ARRAY['pending','claimed','received']));

CREATE TABLE public.perequation_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL, country_id uuid NOT NULL,
  number text NOT NULL,
  period_from date NOT NULL, period_to date NOT NULL,
  status text NOT NULL DEFAULT 'prepared' CHECK (status IN ('prepared','submitted','validated','mandated','settled','cancelled')),
  lines_count integer NOT NULL DEFAULT 0, volume_liters numeric NOT NULL DEFAULT 0,
  provision_amount numeric NOT NULL DEFAULT 0, collected_amount numeric NOT NULL DEFAULT 0, differential_amount numeric NOT NULL DEFAULT 0,
  settled_amount numeric CHECK (settled_amount >= 0), settled_date date, settlement_reference text,
  note text, created_by uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, country_id, number)
);
GRANT SELECT ON public.perequation_claims TO authenticated;
GRANT ALL ON public.perequation_claims TO service_role;
ALTER TABLE public.perequation_claims ENABLE ROW LEVEL SECURITY;
CREATE POLICY "scoped read" ON public.perequation_claims FOR SELECT TO authenticated
  USING ((select public.can_access_tenant_country((select auth.uid()), tenant_id, country_id)));

CREATE TABLE public.perequation_claim_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id uuid NOT NULL REFERENCES public.perequation_claims(id),
  tenant_id uuid NOT NULL, country_id uuid NOT NULL,
  action text NOT NULL, from_status text, to_status text, reason text, data jsonb NOT NULL DEFAULT '{}'::jsonb,
  author_id uuid, author_name text, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.perequation_claim_events TO authenticated;
GRANT ALL ON public.perequation_claim_events TO service_role;
ALTER TABLE public.perequation_claim_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "scoped read" ON public.perequation_claim_events FOR SELECT TO authenticated
  USING ((select public.can_access_tenant_country((select auth.uid()), tenant_id, country_id)));
CREATE INDEX perequation_claim_events_claim_idx ON public.perequation_claim_events(claim_id, created_at);
CREATE TRIGGER perequation_claim_events_immutable BEFORE UPDATE OR DELETE ON public.perequation_claim_events
  FOR EACH ROW EXECUTE FUNCTION public.logistics_immutable();

ALTER TABLE public.perequation_entries ADD COLUMN IF NOT EXISTS claim_id uuid REFERENCES public.perequation_claims(id);
CREATE INDEX IF NOT EXISTS perequation_entries_claim_idx ON public.perequation_entries(claim_id);

CREATE OR REPLACE FUNCTION public.perequation_claim_action(_action text, _data jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); c record; cid uuid; nxt text; ids uuid[]; n int; tn uuid; cn uuid; yr text; seq int; amt numeric;
BEGIN
  IF _action = 'create' THEN
    tn := (_data->>'tenant_id')::uuid; cn := (_data->>'country_id')::uuid;
    IF NOT (can_access_tenant_country(uid, tn, cn) AND (is_platform_admin(uid) OR has_permission(uid,'perequation.edit'))) THEN RAISE EXCEPTION 'Droit perequation.edit requis'; END IF;
    IF NOT tenant_write_allowed(tn) THEN RAISE EXCEPTION 'Licence en lecture seule'; END IF;
    SELECT array_agg((x)::uuid) INTO ids FROM jsonb_array_elements_text(_data->'entry_ids') x;
    IF ids IS NULL OR array_length(ids,1) = 0 THEN RAISE EXCEPTION 'Aucune ligne à réclamer'; END IF;
    SELECT count(*) INTO n FROM perequation_entries WHERE id = ANY(ids) AND tenant_id = tn AND country_id = cn AND status = 'pending' AND claim_id IS NULL;
    IF n <> array_length(ids,1) THEN RAISE EXCEPTION 'Certaines lignes sont déjà réclamées, reçues ou hors périmètre'; END IF;
    yr := to_char(current_date,'YYYY');
    SELECT COALESCE(max((regexp_match(number, '-(\d+)$'))[1]::int),0)+1 INTO seq FROM perequation_claims WHERE tenant_id = tn AND country_id = cn AND number LIKE 'RPQ-'||yr||'-%';
    INSERT INTO perequation_claims(tenant_id,country_id,number,period_from,period_to,lines_count,volume_liters,provision_amount,collected_amount,differential_amount,note,created_by)
    VALUES (tn,cn,'RPQ-'||yr||'-'||lpad(seq::text,4,'0'),(_data->>'period_from')::date,(_data->>'period_to')::date,n,
      (SELECT sum(quantity_liters) FROM perequation_entries WHERE id = ANY(ids)),
      COALESCE((_data->>'provision')::numeric,0),COALESCE((_data->>'collected')::numeric,0),COALESCE((_data->>'differential')::numeric,0),
      nullif(btrim(_data->>'note'),''),uid)
    RETURNING id INTO cid;
    UPDATE perequation_entries SET status='claimed', claim_id=cid WHERE id = ANY(ids);
    INSERT INTO perequation_claim_events(claim_id,tenant_id,country_id,action,to_status,data,author_id,author_name)
    VALUES (cid,tn,cn,'create','prepared',jsonb_build_object('lines',n),uid,(SELECT full_name FROM profiles WHERE user_id=uid));
    RETURN cid;
  END IF;

  SELECT * INTO c FROM perequation_claims WHERE id = (_data->>'id')::uuid FOR UPDATE;
  IF NOT FOUND OR NOT can_access_tenant_country(uid, c.tenant_id, c.country_id) THEN RAISE EXCEPTION 'Réclamation introuvable'; END IF;
  IF NOT (is_platform_admin(uid) OR has_permission(uid,'perequation.edit')) THEN RAISE EXCEPTION 'Droit perequation.edit requis'; END IF;
  IF NOT tenant_write_allowed(c.tenant_id) THEN RAISE EXCEPTION 'Licence en lecture seule'; END IF;
  nxt := CASE
    WHEN _action='submit' AND c.status='prepared' THEN 'submitted'
    WHEN _action='validate' AND c.status='submitted' THEN 'validated'
    WHEN _action='mandate' AND c.status='validated' THEN 'mandated'
    WHEN _action='settle' AND c.status IN ('validated','mandated') THEN 'settled'
    WHEN _action='cancel' AND c.status IN ('prepared','submitted','validated','mandated') THEN 'cancelled'
    ELSE NULL END;
  IF nxt IS NULL THEN RAISE EXCEPTION 'Action % impossible au statut %', _action, c.status; END IF;
  IF _action='cancel' AND COALESCE(btrim(_data->>'reason'),'')='' THEN RAISE EXCEPTION 'Un motif est obligatoire'; END IF;
  IF _action='settle' THEN
    amt := (_data->>'amount')::numeric;
    IF amt IS NULL OR amt < 0 THEN RAISE EXCEPTION 'Montant réglé invalide'; END IF;
    IF (_data->>'date') IS NULL OR (_data->>'date')::date > current_date THEN RAISE EXCEPTION 'Date de règlement invalide'; END IF;
    UPDATE perequation_claims SET settled_amount=amt, settled_date=(_data->>'date')::date, settlement_reference=nullif(btrim(_data->>'reference'),'') WHERE id=c.id;
    UPDATE perequation_entries SET status='received', received_date=(_data->>'date')::date WHERE claim_id=c.id;
  ELSIF _action='cancel' THEN
    UPDATE perequation_entries SET status='pending', claim_id=NULL WHERE claim_id=c.id;
  END IF;
  UPDATE perequation_claims SET status=nxt, updated_at=now() WHERE id=c.id;
  INSERT INTO perequation_claim_events(claim_id,tenant_id,country_id,action,from_status,to_status,reason,data,author_id,author_name)
  VALUES (c.id,c.tenant_id,c.country_id,_action,c.status,nxt,nullif(btrim(_data->>'reason'),''),
    COALESCE(_data - 'id' - 'reason','{}'::jsonb),uid,(SELECT full_name FROM profiles WHERE user_id=uid));
  RETURN c.id;
END $$;
REVOKE EXECUTE ON FUNCTION public.perequation_claim_action(text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.perequation_claim_action(text, jsonb) TO authenticated;