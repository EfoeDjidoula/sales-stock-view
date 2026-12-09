CREATE OR REPLACE FUNCTION public.can_read_index_entries(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_platform_admin(_uid) OR EXISTS (
    SELECT 1 FROM unnest(ARRAY['index_entries.view','index_entries.create','index_entries.edit','index_entries.validate',
      'index_entries.reject','index_entries.administer','manager_accounts.view','synthesis.view','bi.view',
      'dashboard.view','sales.view','reconciliation.view']) c WHERE public.has_permission(_uid, c))
$$;
REVOKE EXECUTE ON FUNCTION public.can_read_index_entries(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_read_index_entries(uuid) TO authenticated, service_role;

CREATE POLICY "Permission gated read" ON public.index_entries AS RESTRICTIVE FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.can_read_index_entries((SELECT auth.uid())));

CREATE OR REPLACE FUNCTION public.closure_payments_four_eyes()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'validated' AND OLD.status = 'submitted'
     AND EXISTS (SELECT 1 FROM public.closure_payments WHERE closure_id = NEW.id)
     AND COALESCE(NEW.source,'') <> 'index'
     AND EXISTS (SELECT 1 FROM public.closure_events WHERE closure_id = NEW.id AND author_id = auth.uid()
                 AND action NOT IN ('validate','reject','reopen'))
  THEN
    RAISE EXCEPTION 'Encaissements saisis manuellement : le validateur ne doit pas avoir participé à la saisie';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.closure_payments_four_eyes() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS closure_payments_four_eyes ON public.daily_closures;
CREATE TRIGGER closure_payments_four_eyes BEFORE UPDATE OF status ON public.daily_closures
  FOR EACH ROW EXECUTE FUNCTION public.closure_payments_four_eyes();