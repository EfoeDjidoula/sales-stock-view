CREATE OR REPLACE FUNCTION public.logistics_vehicle_availability(_tenant uuid, _country uuid)
 RETURNS TABLE(vehicle_id uuid, registration text, kind text, capacity numeric, available boolean, reasons text[])
 LANGUAGE sql STABLE SET search_path TO 'public'
AS $function$
  SELECT v.id, v.registration, v.kind,
    COALESCE(NULLIF((SELECT sum(c.capacity_litres) FROM public.logistics_compartments c WHERE c.vehicle_id = v.id), 0), v.capacity_litres),
    cardinality(b.reasons) = 0, b.reasons || w.reasons
  FROM public.logistics_vehicles v
  CROSS JOIN LATERAL (SELECT array_remove(ARRAY[
    CASE WHEN v.status <> 'active' THEN 'Statut opérationnel : ' || v.status END,
    (SELECT 'Chargement non entièrement dépoté : ' || string_agg(COALESCE(lo.number || ' / ', '') || COALESCE(t.reference, '?'), ', ')
       FROM public.logistics_trips t LEFT JOIN public.depot_lifting_orders lo ON lo.trip_id = t.id
      WHERE (t.truck_id = v.id OR t.tanker_id = v.id) AND t.status NOT IN ('delivered','cancelled'))
  ]::text[], NULL) AS reasons) b
  CROSS JOIN LATERAL (SELECT array_remove(ARRAY[
    (SELECT 'À régulariser (non bloquant) — document expiré : ' || string_agg(d.doc_type || ' (' || to_char(d.expires_on, 'DD/MM/YYYY') || ')', ', ')
       FROM public.logistics_documents d WHERE d.vehicle_id = v.id AND d.expires_on < CURRENT_DATE),
    (SELECT 'À régulariser (non bloquant) — document manquant : ' || string_agg(x, ', ') FROM unnest(ARRAY['Assurance','Carte grise','Visite technique']) x
      WHERE NOT EXISTS (SELECT 1 FROM public.logistics_documents d WHERE d.vehicle_id = v.id AND d.doc_type = x))
  ]::text[], NULL) AS reasons) w
  WHERE v.tenant_id = _tenant AND v.country_id = _country
$function$;