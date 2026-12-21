-- FCM registration tokens: long opaque strings, so uniqueness moves to a hash index (btree rows cannot hold 4096 chars).
ALTER TABLE public.push_devices DROP CONSTRAINT push_devices_token_key;
CREATE UNIQUE INDEX push_devices_token_hash_key ON public.push_devices (md5(token));

ALTER TABLE public.push_outbox ADD COLUMN delivered_devices uuid[] NOT NULL DEFAULT '{}';
COMMENT ON COLUMN public.push_outbox.delivered_devices IS 'push_devices ids already served: a retry never sends twice to the same phone';
COMMENT ON TABLE public.push_tickets IS 'DEPRECATED: Expo receipts, unused since alerts go through Firebase Cloud Messaging';

CREATE OR REPLACE FUNCTION public.register_push_device(_token text, _platform text, _lang text DEFAULT 'fr')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid();
  t text := btrim(coalesce(_token, ''));
  p text := lower(btrim(coalesce(_platform, '')));
  l text := lower(left(btrim(coalesce(_lang, 'fr')), 2));
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Non authentifié' USING ERRCODE = '42501'; END IF;
  IF length(t) > 4096 OR t !~ '^\S+$' THEN RAISE EXCEPTION 'Jeton de notification invalide'; END IF;
  IF p NOT IN ('ios','android') THEN RAISE EXCEPTION 'Plateforme invalide'; END IF;
  IF l NOT IN ('fr','en') THEN l := 'fr'; END IF;
  INSERT INTO public.push_devices (user_id, token, platform, lang) VALUES (uid, t, p, l)
  ON CONFLICT (md5(token)) DO UPDATE SET user_id = uid, token = EXCLUDED.token, platform = p, lang = l, updated_at = now();
  -- Keep at most 10 phones per account.
  DELETE FROM public.push_devices d WHERE d.user_id = uid
    AND d.id NOT IN (SELECT x.id FROM public.push_devices x WHERE x.user_id = uid ORDER BY x.updated_at DESC, x.id LIMIT 10);
END $$;

CREATE OR REPLACE FUNCTION public.unregister_push_device(_token text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t text := btrim(coalesce(_token, ''));
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Non authentifié' USING ERRCODE = '42501'; END IF;
  DELETE FROM public.push_devices WHERE md5(token) = md5(t) AND token = t AND user_id = auth.uid();
END $$;