-- Read-only regression checks for the active tenant/country setting.
-- Each check raises division_by_zero if the business rule regresses.
WITH configured AS (
  SELECT * FROM public.reconciliation_tolerances
  WHERE tenant_id = 'c58205dd-0099-4c98-afaf-2f15b9a4aeff'
    AND country_id = '75ff68df-5d76-4d04-8ab8-ffaf28a05daa'
    AND product_id IS NULL
), checks AS (
  SELECT '3 per 1000 = 0.3 percent anomaly threshold' AS rule,
    count(*) = 1 AND coalesce(bool_and(vol_anomaly_pct = 0.3), false) AS passed
  FROM configured
  UNION ALL
  SELECT 'exactly 3 per 1000 is within tolerance',
    coalesce(bool_and(public.recon_classify(0.3, 0, c::public.reconciliation_tolerances) = 'conforme'), false)
  FROM configured c
  UNION ALL
  SELECT 'positive excess over 3 per 1000 is anomalous',
    coalesce(bool_and(public.recon_classify(0.3001, 0, c::public.reconciliation_tolerances) = 'anomalie'), false)
  FROM configured c
  UNION ALL
  SELECT 'negative excess over 3 per 1000 is anomalous',
    coalesce(bool_and(public.recon_classify(-0.3001, 0, c::public.reconciliation_tolerances) = 'anomalie'), false)
  FROM configured c
  UNION ALL
  SELECT 'existing critical and financial thresholds are preserved',
    coalesce(bool_and(vol_critical_pct = 1 AND amt_watch = 5000 AND amt_anomaly = 20000 AND amt_critical = 100000), false)
  FROM configured
)
SELECT rule, 1 / CASE WHEN passed THEN 1 ELSE 0 END AS passed FROM checks;