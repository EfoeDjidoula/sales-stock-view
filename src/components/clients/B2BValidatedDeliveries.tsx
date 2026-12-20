import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useScope } from "@/hooks/useScope";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { deliveredLitres, deliveryBillingStatus, type B2BDelivery } from "@/lib/b2bDeliveryBilling";

export function B2BValidatedDeliveries({ clientId, t }: { clientId: string; t: (fr: string, en: string) => string }) {
  const { tenantId, countryId } = useScope();
  const query = useQuery({
    queryKey: ["b2b-deliveries", tenantId, countryId], enabled: !!tenantId && !!countryId,
    refetchInterval: 30_000,
    queryFn: async () => {
      if (!tenantId || !countryId) return [];
      const { data, error } = await supabase.rpc("b2b_site_deliveries", { _tenant: tenantId, _country: countryId });
      if (error) throw error;
      return (data ?? []) as unknown as B2BDelivery[];
    },
  });
  const deliveries = (query.data ?? []).filter(d => d.client_id === clientId);
  const number = (value: number) => Number(value).toLocaleString("fr-FR");
  return <section className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="font-semibold">{t("Livraisons sur site validées", "Validated site deliveries")}</h4>
      <span className="text-sm tabular-nums">{number(deliveredLitres(deliveries))} L</span>
    </div>
    {query.isLoading ? <p className="text-muted-foreground">{t("Chargement…", "Loading…")}</p> : query.error ? <p role="alert" className="text-destructive">{query.error.message}</p> :
      <Table><TableHeader><TableRow>
        {[t("Date", "Date"), "BL", t("Transport", "Trip"), t("Site livré", "Delivery site"), t("Produit", "Product"), t("Livré (L)", "Delivered (L)"), t("Prix officiel (FCFA/L)", "Official price (FCFA/L)"), t("Remise (FCFA/L)", "Discount (FCFA/L)"), t("Montant", "Amount"), t("Facturation", "Billing")].map(label => <TableHead key={label}>{label}</TableHead>)}
      </TableRow></TableHeader><TableBody>
        {deliveries.map(d => <TableRow key={d.id}>
          <TableCell>{new Date(d.delivered_at).toLocaleDateString("fr-FR")}</TableCell>
          <TableCell className="font-mono text-xs">{d.bl_number ?? "—"}</TableCell>
          <TableCell className="font-mono text-xs">{d.trip_reference}</TableCell>
          <TableCell>{d.site_name ?? d.client_name}</TableCell>
          <TableCell>{d.product_name}</TableCell><TableCell className="tabular-nums">{number(d.litres)}</TableCell>
          <TableCell className="tabular-nums">{d.official_unit_price == null ? "—" : number(d.official_unit_price)}</TableCell>
          <TableCell className="tabular-nums">{number(d.discount_per_litre ?? 0)}</TableCell>
          <TableCell className="tabular-nums">{d.amount === null ? "—" : `${number(d.amount)} FCFA`}</TableCell>
          <TableCell><Badge variant="secondary">{deliveryBillingStatus(d) === "billed" ? t("Facturée", "Billed") : deliveryBillingStatus(d) === "unbilled" ? t("À facturer", "Unbilled") : t("Conditions de crédit / prix à vérifier", "Check credit terms / price")}</Badge></TableCell>
        </TableRow>)}
        {!deliveries.length && <TableRow><TableCell colSpan={10} className="text-muted-foreground text-center">{t("Aucune livraison sur site validée.", "No validated site delivery.")}</TableCell></TableRow>}
      </TableBody></Table>}
  </section>;
}