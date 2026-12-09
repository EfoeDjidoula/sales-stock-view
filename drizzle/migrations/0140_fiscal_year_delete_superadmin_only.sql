CREATE POLICY "Delete only via superadmin RPC" ON public.fiscal_years AS RESTRICTIVE FOR DELETE TO authenticated USING (false);

CREATE OR REPLACE FUNCTION public.delete_fiscal_year(_id uuid, _reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE fy record;
BEGIN
  IF NOT is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'Suppression d''exercice réservée au Super Admin'; END IF;
  IF length(btrim(coalesce(_reason,''))) < 20 THEN RAISE EXCEPTION 'Motif obligatoire et détaillé (20 caractères minimum)'; END IF;
  SELECT * INTO fy FROM fiscal_years WHERE id = _id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Exercice introuvable'; END IF;
  PERFORM log_audit_event('fiscal_year_delete', 'fiscal_years', 'fiscal_year', _id::text, fy.country_id, jsonb_build_object('year', fy.year, 'reason', btrim(_reason), 'row', to_jsonb(fy)), NULL);
  DELETE FROM fiscal_years WHERE id = _id;
END $$;
REVOKE EXECUTE ON FUNCTION public.delete_fiscal_year(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.delete_fiscal_year(uuid, text) TO authenticated;