-- Mobile push notifications (Expo): devices, outbox, enqueue triggers.

CREATE TABLE public.push_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  token text NOT NULL UNIQUE,
  platform text NOT NULL CHECK (platform IN ('ios','android')),
  lang text NOT NULL DEFAULT 'fr' CHECK (lang IN ('fr','en')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_devices_user_idx ON public.push_devices (user_id, updated_at DESC);
GRANT SELECT ON public.push_devices TO authenticated;
GRANT ALL ON public.push_devices TO service_role;
ALTER TABLE public.push_devices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "push devices own read" ON public.push_devices FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE TABLE public.push_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('validated','rejected','truck')),
  entity_id uuid NOT NULL,
  recipients uuid[] NOT NULL,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sending','sent','skipped','failed')),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  claimed_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_outbox_pending_idx ON public.push_outbox (created_at) WHERE status IN ('pending','sending');
CREATE INDEX push_outbox_entity_idx ON public.push_outbox (kind, entity_id);
GRANT ALL ON public.push_outbox TO service_role;
ALTER TABLE public.push_outbox ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.push_tickets (
  ticket_id text PRIMARY KEY,
  token text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_tickets_created_idx ON public.push_tickets (created_at);
GRANT ALL ON public.push_tickets TO service_role;
ALTER TABLE public.push_tickets ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.push_dispatch_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  url text NOT NULL,
  secret text NOT NULL
);
GRANT ALL ON public.push_dispatch_config TO service_role;
ALTER TABLE public.push_dispatch_config ENABLE ROW LEVEL SECURITY;
INSERT INTO public.push_dispatch_config (url, secret)
VALUES ('https://zpnnwiddxjotndguhqsc.supabase.co/functions/v1/push-dispatch',
        replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));

-- Called by the mobile app (exact names and parameters).
CREATE FUNCTION public.register_push_device(_token text, _platform text, _lang text DEFAULT 'fr')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid();
  t text := btrim(coalesce(_token, ''));
  p text := lower(btrim(coalesce(_platform, '')));
  l text := lower(left(btrim(coalesce(_lang, 'fr')), 2));
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Non authentifié' USING ERRCODE = '42501'; END IF;
  IF t !~ '^Expo(nent)?PushToken\[[^\]\s]{1,180}\]$' THEN RAISE EXCEPTION 'Jeton de notification invalide'; END IF;
  IF p NOT IN ('ios','android') THEN RAISE EXCEPTION 'Plateforme invalide'; END IF;
  IF l NOT IN ('fr','en') THEN l := 'fr'; END IF;
  INSERT INTO public.push_devices (user_id, token, platform, lang) VALUES (uid, t, p, l)
  ON CONFLICT (token) DO UPDATE SET user_id = uid, platform = p, lang = l, updated_at = now();
  -- Keep at most 10 phones per account.
  DELETE FROM public.push_devices d WHERE d.user_id = uid
    AND d.id NOT IN (SELECT x.id FROM public.push_devices x WHERE x.user_id = uid ORDER BY x.updated_at DESC, x.id LIMIT 10);
END $$;
REVOKE ALL ON FUNCTION public.register_push_device(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_push_device(text, text, text) TO authenticated;

CREATE FUNCTION public.unregister_push_device(_token text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Non authentifié' USING ERRCODE = '42501'; END IF;
  DELETE FROM public.push_devices WHERE token = btrim(coalesce(_token, '')) AND user_id = auth.uid();
END $$;
REVOKE ALL ON FUNCTION public.unregister_push_device(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unregister_push_device(text) TO authenticated;

-- Internal: one outbox row per event, then wake the sender after commit.
CREATE FUNCTION public.push_enqueue(_kind text, _entity uuid, _recipients uuid[], _payload jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r uuid[]; cfg record;
BEGIN
  SELECT array_agg(DISTINCT d.user_id) INTO r FROM public.push_devices d WHERE d.user_id = ANY (_recipients);
  IF r IS NULL THEN RETURN; END IF;
  INSERT INTO public.push_outbox (kind, entity_id, recipients, payload) VALUES (_kind, _entity, r, _payload);
  SELECT url, secret INTO cfg FROM public.push_dispatch_config LIMIT 1;
  IF FOUND THEN
    PERFORM net.http_post(url := cfg.url, body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', cfg.secret),
      timeout_milliseconds := 20000);
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.push_enqueue(text, uuid, uuid[], jsonb) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.push_index_entry_after() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE at_ms bigint := (extract(epoch FROM clock_timestamp()) * 1000)::bigint;
BEGIN
  BEGIN
    IF NEW.user_id IS NOT NULL THEN
      PERFORM public.push_enqueue(
        CASE NEW.status WHEN 'valide' THEN 'validated' ELSE 'rejected' END, NEW.id, ARRAY[NEW.user_id],
        jsonb_build_object('entry_id', NEW.id, 'date', to_char(NEW.entry_date, 'YYYY-MM-DD'), 'at', at_ms,
          'reason', CASE WHEN NEW.status = 'rejete' THEN nullif(btrim(NEW.rejection_reason), '') END));
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'push_index_entry_after: %', SQLERRM; -- an alert never blocks a decision
  END;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.push_index_entry_after() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER push_notify AFTER UPDATE OF status ON public.index_entries
  FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status IN ('valide','rejete'))
  EXECUTE FUNCTION public.push_index_entry_after();

CREATE FUNCTION public.push_trip_arrived_after() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE at_ms bigint := (extract(epoch FROM clock_timestamp()) * 1000)::bigint; users uuid[]; reg text;
BEGIN
  BEGIN
    IF EXISTS (SELECT 1 FROM public.push_outbox o WHERE o.kind = 'truck' AND o.entity_id = NEW.id) THEN RETURN NULL; END IF;
    SELECT array_agg(DISTINCT sa.user_id) INTO users FROM public.logistics_trip_loads l
      JOIN public.station_assignments sa ON sa.station_id = l.station_id WHERE l.trip_id = NEW.id;
    IF users IS NOT NULL THEN
      SELECT v.registration INTO reg FROM public.logistics_vehicles v WHERE v.id = NEW.truck_id;
      PERFORM public.push_enqueue('truck', NEW.id, users,
        jsonb_build_object('trip_id', NEW.id, 'at', at_ms, 'truck', coalesce(reg, ''), 'reference', coalesce(NEW.reference, '')));
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'push_trip_arrived_after: %', SQLERRM;
  END;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.push_trip_arrived_after() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER push_notify AFTER UPDATE OF status ON public.logistics_trips
  FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'arrived')
  EXECUTE FUNCTION public.push_trip_arrived_after();

-- Sender only: claim events atomically so two concurrent runs never send the same alert twice.
CREATE FUNCTION public.push_claim(_limit integer DEFAULT 50)
RETURNS SETOF public.push_outbox LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.push_outbox o SET status = 'sending', attempts = o.attempts + 1, claimed_at = now()
  WHERE o.id IN (
    SELECT x.id FROM public.push_outbox x
    WHERE (x.status = 'pending' OR (x.status = 'sending' AND x.claimed_at < now() - interval '3 minutes'))
      AND x.attempts < 5 AND x.created_at > now() - interval '24 hours'
    ORDER BY x.created_at LIMIT greatest(1, least(coalesce(_limit, 50), 200)) FOR UPDATE SKIP LOCKED)
  RETURNING o.*;
$$;
REVOKE ALL ON FUNCTION public.push_claim(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.push_claim(integer) TO service_role;