-- Annual close readiness: A/B/C points are blocking, except unsigned delivery notes (13), kept as a warning.
CREATE OR REPLACE FUNCTION public.fiscal_year_ready_internal(_summary jsonb,_checklist jsonb)
RETURNS void LANGUAGE plpgsql SET search_path=public AS $$
DECLARE i int; s jsonb;
BEGIN
  IF coalesce((_summary->>'end_reached')::boolean,false)=false THEN RAISE EXCEPTION 'La clôture annuelle est possible après le 31 décembre'; END IF;
  FOR i IN 1..15 LOOP
    CONTINUE WHEN i=13;
    IF _checklist->'checked'->i::text IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Confirmez le point % de la checklist',i; END IF;
    IF i NOT IN (5,8) AND coalesce((_summary->'counts'->>i::text)::bigint,0)>0 THEN RAISE EXCEPTION 'Le point % présente encore des anomalies à corriger',i; END IF;
  END LOOP;
  FOR s IN SELECT value FROM jsonb_array_elements(_summary->'stations_without_entries') LOOP
    IF length(btrim(coalesce(_checklist->'notes'->>('station_'||(s->>'id')),'')))<10 THEN RAISE EXCEPTION 'Justifiez la station sans saisie : %',s->>'name'; END IF;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.fiscal_year_ready_internal(jsonb,jsonb) FROM PUBLIC,anon,authenticated;

DO $t$
DECLARE c jsonb := (SELECT jsonb_build_object('checked',jsonb_object_agg(g::text,true),'notes','{}'::jsonb) FROM generate_series(1,15) g WHERE g<>13);
BEGIN
  PERFORM public.fiscal_year_ready_internal('{"end_reached":true,"counts":{"13":269},"stations_without_entries":[]}'::jsonb,c);
  BEGIN
    PERFORM public.fiscal_year_ready_internal('{"end_reached":true,"counts":{"15":4},"stations_without_entries":[]}'::jsonb,c);
    RAISE EXCEPTION 'Expired documents did not block' USING ERRCODE='Z0002';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Le point 15 présente encore%' THEN RAISE; END IF; END;
END $t$;
