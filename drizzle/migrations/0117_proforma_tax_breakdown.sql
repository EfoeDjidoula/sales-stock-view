ALTER TABLE public.depot_proforma_lines
  ADD COLUMN IF NOT EXISTS tsupp_per_l numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rcs_per_l numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sts_per_l numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS base_amount numeric,
  ADD COLUMN IF NOT EXISTS tsupp_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rcs_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sts_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS vat_amount numeric;

UPDATE public.depot_proforma_lines SET base_amount = amount_ht, vat_amount = tax_amount WHERE base_amount IS NULL;

CREATE OR REPLACE FUNCTION public.depot_proforma_line_breakdown() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE b numeric; ts numeric; rc numeric; sc numeric; v numeric;
BEGIN
  IF NEW.tsupp_per_l < 0 OR NEW.rcs_per_l < 0 OR NEW.sts_per_l < 0 THEN RAISE EXCEPTION 'Taxes par litre négatives interdites'; END IF;
  b := round(NEW.qty_litres * NEW.unit_price, 2);
  IF NEW.tsupp_per_l = 0 AND NEW.rcs_per_l = 0 AND NEW.sts_per_l = 0 THEN
    NEW.base_amount := NEW.amount_ht; NEW.tsupp_amount := 0; NEW.rcs_amount := 0; NEW.sts_amount := 0; NEW.vat_amount := NEW.tax_amount;
    RETURN NEW;
  END IF;
  ts := round(NEW.qty_litres * NEW.tsupp_per_l, 2);
  rc := round(NEW.qty_litres * NEW.rcs_per_l, 2);
  sc := round(NEW.qty_litres * NEW.sts_per_l, 2);
  v := round((b + ts) * NEW.tax_rate / 100, 0);
  NEW.base_amount := b; NEW.tsupp_amount := ts; NEW.rcs_amount := rc; NEW.sts_amount := sc; NEW.vat_amount := v;
  NEW.amount_ht := b + ts; NEW.tax_amount := rc + sc + v; NEW.amount_ttc := b + ts + rc + sc + v;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS depot_proforma_line_breakdown ON public.depot_proforma_lines;
CREATE TRIGGER depot_proforma_line_breakdown BEFORE INSERT OR UPDATE OF qty_litres, unit_price, tax_rate, tsupp_per_l, rcs_per_l, sts_per_l
  ON public.depot_proforma_lines FOR EACH ROW EXECUTE FUNCTION public.depot_proforma_line_breakdown();

DO $do$
DECLARE f text; def text; nd text;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.depot_supply_action(text,jsonb)','public.depot_po_edit(text,jsonb)'] LOOP
    def := pg_get_functiondef(f::regprocedure);
    nd := replace(def, 'tax_rate, amount_ht, tax_amount, amount_ttc)', 'tax_rate, amount_ht, tax_amount, amount_ttc, tsupp_per_l, rcs_per_l, sts_per_l)');
    nd := replace(nd, 'r, ht, tx, ht+tx)', 'r, ht, tx, ht+tx, COALESCE(NULLIF(l->>''tsupp_per_l'','''')::numeric,0), COALESCE(NULLIF(l->>''rcs_per_l'','''')::numeric,0), COALESCE(NULLIF(l->>''sts_per_l'','''')::numeric,0))');
    IF position('amount_ttc, tsupp_per_l' in nd) = 0 OR position('''sts_per_l''' in nd) = 0 THEN RAISE EXCEPTION 'Patch % non appliqué', f; END IF;
    EXECUTE nd;
  END LOOP;
END $do$;