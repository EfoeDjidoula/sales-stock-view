CREATE OR REPLACE FUNCTION public.logistics_discharge_closed_day_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM index_entries WHERE station_id = NEW.station_id AND entry_date = NEW.discharge_date AND status = 'valide')
     OR EXISTS (SELECT 1 FROM daily_closures WHERE station_id = NEW.station_id AND closure_date = NEW.discharge_date AND status IN ('submitted','validated')) THEN
    RAISE EXCEPTION 'Dépotage refusé : la vente du % est déjà clôturée pour cette station. Vérifiez la date du dépotage ou faites rouvrir la journée avant de réceptionner.', to_char(NEW.discharge_date,'DD/MM/YYYY');
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.logistics_discharge_closed_day_guard() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS logistics_discharge_closed_day ON public.logistics_discharges;
CREATE TRIGGER logistics_discharge_closed_day BEFORE INSERT ON public.logistics_discharges FOR EACH ROW EXECUTE FUNCTION public.logistics_discharge_closed_day_guard();