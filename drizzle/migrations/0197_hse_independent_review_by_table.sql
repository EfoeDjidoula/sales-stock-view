-- The independent-review rule read an inspection-only field while handling corrective actions,
-- which could make submitting or closing a corrective action fail. Each table now has its own branch.
CREATE OR REPLACE FUNCTION public.sec_hse_independent()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'hse_inspections' THEN
    IF NEW.status = 'validated' AND OLD.status = 'submitted' AND OLD.submitted_by = auth.uid() THEN
      RAISE EXCEPTION 'Une inspection doit être validée par une autre personne que celle qui l''a soumise';
    END IF;
  ELSIF TG_TABLE_NAME = 'hse_nonconformities' THEN
    IF NEW.status = 'closed' AND OLD.status = 'pending_validation' AND OLD.closure_submitted_by = auth.uid() THEN
      RAISE EXCEPTION 'La clôture doit être validée par une autre personne que celle qui l''a soumise';
    END IF;
  END IF;
  RETURN NEW;
END $function$;
