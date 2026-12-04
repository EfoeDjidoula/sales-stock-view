ALTER TABLE public.b2b_consumptions ADD COLUMN delivery_id uuid REFERENCES public.logistics_load_deliveries(id);
CREATE UNIQUE INDEX b2b_consumptions_delivery_unique ON public.b2b_consumptions(delivery_id) WHERE delivery_id IS NOT NULL;
ALTER TABLE public.b2b_consumptions ALTER COLUMN station_id DROP NOT NULL;
ALTER TABLE public.b2b_consumptions ADD CONSTRAINT b2b_consumption_origin CHECK (station_id IS NOT NULL OR delivery_id IS NOT NULL);
CREATE OR REPLACE FUNCTION public.b2b_site_deliveries(_tenant uuid, _country uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
IF auth.uid() IS NULL OR NOT public.can_access_tenant_country(auth.uid(),_tenant,_country) OR NOT public.is_module_enabled(_tenant,_country,'clients_b2b') OR NOT (public.has_permission(auth.uid(),'b2b.view') OR public.has_permission(auth.uid(),'clients.view') OR public.is_platform_admin(auth.uid())) THEN RAISE EXCEPTION 'Accès B2B refusé'; END IF;
RETURN COALESCE((SELECT jsonb_agg(row_data ORDER BY delivered_at DESC) FROM (
SELECT d.id, l.client_id, l.product_id, d.qty_delivered AS litres, d.delivered_at, t.reference AS trip_reference, n.number AS bl_number, c.name AS client_name, p.name AS product_name, b.id AS consumption_id, b.unit_price, b.amount, EXISTS(SELECT 1 FROM public.b2b_invoice_lines il WHERE il.consumption_id=b.id) AS billed
FROM public.logistics_load_deliveries d
JOIN public.logistics_trip_loads l ON l.id=d.load_id AND l.tenant_id=_tenant AND l.country_id=_country AND l.destination_type='client'
JOIN public.logistics_trips t ON t.id=d.trip_id AND t.tenant_id=_tenant AND t.country_id=_country
JOIN public.clients c ON c.id=l.client_id AND c.tenant_id=_tenant AND c.country_id=_country
JOIN public.petroleum_products p ON p.id=l.product_id AND p.tenant_id=_tenant AND p.country_id=_country
LEFT JOIN public.logistics_delivery_notes n ON n.trip_id=t.id AND n.client_id=l.client_id AND n.tenant_id=_tenant AND n.country_id=_country
LEFT JOIN public.b2b_consumptions b ON b.delivery_id=d.id AND b.tenant_id=_tenant AND b.country_id=_country
WHERE d.tenant_id=_tenant AND d.country_id=_country
) row_data),'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.b2b_site_deliveries(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.b2b_site_deliveries(uuid,uuid) TO authenticated,service_role;