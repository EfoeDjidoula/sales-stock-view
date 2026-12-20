DO $$
DECLARE src text; old_join text := 'LEFT JOIN public.logistics_delivery_notes n ON n.trip_id=t.id AND n.client_id=l.client_id AND n.tenant_id=_tenant AND n.country_id=_country'; old_lookup text := '(SELECT n.number FROM logistics_delivery_notes n WHERE n.trip_id=t.id AND n.tenant_id=_tenant AND n.country_id=_country AND (n.station_id=l.station_id OR n.client_id=l.client_id) ORDER BY n.created_at LIMIT 1)';
BEGIN
 src:=pg_get_functiondef('public.b2b_site_deliveries(uuid,uuid)'::regprocedure);
 IF position(old_join in src)=0 THEN RAISE EXCEPTION 'Jointure B2B attendue introuvable'; END IF;
 EXECUTE replace(src,old_join,'LEFT JOIN LATERAL (SELECT dn.number FROM public.logistics_delivery_notes dn WHERE dn.trip_id=t.id AND dn.client_id=l.client_id AND dn.tenant_id=_tenant AND dn.country_id=_country AND dn.superseded_at IS NULL ORDER BY dn.created_at DESC,dn.id DESC LIMIT 1) n ON true');
 src:=pg_get_functiondef('public.perequation_togo_bordereau(uuid,uuid,date,date)'::regprocedure);
 IF position(old_lookup in src)=0 THEN RAISE EXCEPTION 'Lecture BL Togo attendue introuvable'; END IF;
 EXECUTE replace(src,old_lookup,'(SELECT n.number FROM logistics_delivery_notes n WHERE n.trip_id=t.id AND n.tenant_id=_tenant AND n.country_id=_country AND (n.station_id=l.station_id OR n.client_id=l.client_id) AND n.superseded_at IS NULL ORDER BY n.created_at DESC,n.id DESC LIMIT 1)');
END $$;