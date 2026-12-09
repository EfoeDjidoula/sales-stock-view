CREATE OR REPLACE FUNCTION public.closure_payment_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE st uuid; ok boolean;
BEGIN
  SELECT station_id INTO st FROM public.daily_closures WHERE id = NEW.closure_id;
  IF auth.uid() IS NOT NULL AND NOT public.can_write_station(auth.uid(), st) THEN
    RAISE EXCEPTION 'Encaissement refusé : vous n''êtes pas rattaché à cette station';
  END IF;
  IF NEW.amount IS NULL OR NEW.amount < 0 THEN
    RAISE EXCEPTION 'Montant d''encaissement invalide';
  END IF;
  SELECT EXISTS (SELECT 1 FROM public.payment_methods pm WHERE pm.id = NEW.payment_method_id
     AND pm.tenant_id = NEW.tenant_id AND (pm.country_id IS NULL OR pm.country_id = NEW.country_id)) INTO ok;
  IF NOT ok THEN RAISE EXCEPTION 'Mode de paiement hors périmètre'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS closure_payment_guard ON public.closure_payments;
CREATE TRIGGER closure_payment_guard BEFORE INSERT OR UPDATE ON public.closure_payments
  FOR EACH ROW EXECUTE FUNCTION public.closure_payment_guard();

CREATE OR REPLACE FUNCTION public.orders_amounts_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF NEW.unit_price IS NULL OR NEW.unit_price <= 0 OR NEW.total_quantity IS NULL OR NEW.total_quantity <= 0 THEN
    RAISE EXCEPTION 'Prix unitaire et quantité doivent être positifs';
  END IF;
  NEW.amount_ht := round(NEW.unit_price * NEW.total_quantity, 2);
  NEW.amount_ttc := round(NEW.amount_ht * 1.18, 2);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS orders_amounts_guard ON public.orders;
CREATE TRIGGER orders_amounts_guard BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.orders_amounts_guard();