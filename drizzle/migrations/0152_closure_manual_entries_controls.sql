CREATE OR REPLACE FUNCTION public.closure_sales_manual_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF current_user = 'authenticated' AND COALESCE(NEW.volume_mode,'index') <> 'index'
     AND NOT public.has_permission(auth.uid(),'sales.edit') THEN
    RAISE EXCEPTION 'Volume manuel refusé : saisissez les index ou demandez la permission de modification des ventes';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS closure_sales_manual_guard ON public.closure_sales;
CREATE TRIGGER closure_sales_manual_guard BEFORE INSERT OR UPDATE ON public.closure_sales
  FOR EACH ROW EXECUTE FUNCTION public.closure_sales_manual_guard();

CREATE OR REPLACE FUNCTION public.closure_payments_four_eyes()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.status = 'validated' AND OLD.status = 'submitted'
     AND COALESCE(NEW.source,'') <> 'index'
     AND (EXISTS (SELECT 1 FROM public.closure_payments WHERE closure_id = NEW.id)
          OR EXISTS (SELECT 1 FROM public.closure_sales WHERE closure_id = NEW.id AND COALESCE(volume_mode,'index') <> 'index'))
     AND (NEW.created_by = auth.uid()
          OR EXISTS (SELECT 1 FROM public.closure_events WHERE closure_id = NEW.id AND author_id = auth.uid()
                     AND action NOT IN ('validate','reject','reopen')))
  THEN
    RAISE EXCEPTION 'Encaissements ou volumes saisis manuellement : le validateur ne doit pas avoir participé à la saisie';
  END IF;
  RETURN NEW;
END $$;