import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useScope } from "@/hooks/useScope";
import { usePermissions } from "@/hooks/usePermissions";
import { useLanguage } from "@/hooks/useLanguage";
import { receptionPages } from "@/lib/depotageReceptions";
import { b2bSiteRows } from "@/lib/b2bSiteDeliveries";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

const db = supabase as any; // eslint-disable-line @typescript-eslint/no-explicit-any
const fmt = (n: number | null | undefined) => (n == null ? "—" : Number(n).toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " "));
const d = (v?: string | null) => (v ? v.slice(0, 10).split("-").reverse().join("/") : "—");

/** Réception des livraisons sur sites / chantiers B2B, compartiment par compartiment (même contrôle serveur que Transports → Sites). */
export const B2BSiteDeliveries = () => {
  const { t } = useLanguage();
  const { scopeQuery, tenantId, countryId } = useScope();
  const { can } = usePermissions();
  const canWrite = can("supplies", "create") || can("supplies", "edit") || can("supplies", "validate");
  const qc = useQueryClient();
  const [site, setSite] = useState<any>(null); // eslint-disable-line @typescript-eslint/no-explicit-any
  const [qty, setQty] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["b2b-site-deliveries", tenantId, countryId],
    enabled: !!tenantId,
    refetchInterval: 30000,
    queryFn: async () => {
      const loads = await receptionPages((f, to) => scopeQuery(db.from("logistics_trip_loads").select("*")).eq("destination_type", "client").order("id").range(f, to));
      const tripIds = [...new Set(loads.map((l) => l.trip_id))];
      if (!tripIds.length) return { rows: [], clients: [], products: [], comps: [], notes: [] };
      const chunk = (ids: string[], q: (ids: string[]) => PromiseLike<any>) => Promise.all(Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => q(ids.slice(i * 100, i * 100 + 100)))).then((rs) => { const e = rs.find((r) => r.error); if (e) throw e.error; return rs.flatMap((r) => r.data ?? []); }); // eslint-disable-line @typescript-eslint/no-explicit-any
      const [trips, deliveries, clients, products, comps, notes] = await Promise.all([
        chunk(tripIds, (ids) => db.from("logistics_trips").select("id,reference,status,created_at,logistics_vehicles!logistics_trips_truck_id_fkey(registration)").in("id", ids)),
        chunk(tripIds, (ids) => db.from("logistics_load_deliveries").select("load_id,qty_delivered,delivered_at").in("trip_id", ids)),
        receptionPages((f, to) => scopeQuery(db.from("clients").select("id,name")).order("id").range(f, to)),
        receptionPages((f, to) => scopeQuery(db.from("petroleum_products").select("id,name")).order("id").range(f, to)),
        chunk([...new Set(loads.map((l) => l.compartment_id))], (ids) => db.from("logistics_compartments").select("id,position").in("id", ids)),
        chunk(tripIds, (ids) => db.from("logistics_delivery_notes").select("trip_id,client_id,number").in("trip_id", ids)),
      ]);
      return { rows: b2bSiteRows(loads, deliveries, trips), clients, products, comps, notes };
    },
  });
  const nm = (list: any[] = [], id: string) => list.find((x) => x.id === id)?.name ?? "—"; // eslint-disable-line @typescript-eslint/no-explicit-any
  const bl = (r: any) => data?.notes.find((n: any) => n.trip_id === r.trip.id && n.client_id === r.client_id)?.number ?? "—"; // eslint-disable-line @typescript-eslint/no-explicit-any

  const openSite = (r: any) => { setSite(r); setQty(Object.fromEntries(r.loads.map((l: any) => [l.id, String(l.qty_litres)]))); }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const confirm = async () => {
    const lines = site.loads.map((l: any) => ({ load_id: l.id, qty_delivered: qty[l.id] })); // eslint-disable-line @typescript-eslint/no-explicit-any
    if (lines.some((l: any) => l.qty_delivered === "" || Number(l.qty_delivered) < 0)) return toast.error(t("Quantité manquante")); // eslint-disable-line @typescript-eslint/no-explicit-any
    if (site.loads.some((l: any) => Number(qty[l.id]) > Number(l.qty_litres))) return toast.error(t("Quantité supérieure à la capacité du compartiment")); // eslint-disable-line @typescript-eslint/no-explicit-any
    setBusy(true);
    const { error } = await db.rpc("logistics_confirm_site", { _trip: site.trip.id, _lines: lines });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(t("Réception du site enregistrée"));
    setSite(null); qc.invalidateQueries();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg"><Building2 className="h-5 w-5 text-primary" /> {t("Livraisons sites & chantiers B2B")}</CardTitle>
        <CardDescription>{t("Confirmez ici les quantités livrées sur les sites clients dès que le camion est sur place. Les sites n'ont pas de cuve suivie : aucun stock station n'est modifié.")}</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {isError ? <p role="alert" className="p-4 text-destructive">{t("Erreur lors du chargement des données")}</p>
        : isLoading ? <div className="space-y-2 p-4">{[0, 1].map((i) => <Skeleton key={i} className="h-8 w-full" />)}</div>
        : !data?.rows.length ? <p className="py-8 text-center text-muted-foreground">{t("Aucune livraison vers un site B2B")}</p>
        : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow>
                <TableHead>{t("Date")}</TableHead><TableHead>{t("Transport")}</TableHead><TableHead>{t("Site client")}</TableHead><TableHead>{t("Camion")}</TableHead><TableHead>BL</TableHead>
                <TableHead className="text-right">{t("Prévu")}</TableHead><TableHead className="text-right">{t("Livré")}</TableHead><TableHead className="text-right">{t("Écart")}</TableHead><TableHead>{t("Statut")}</TableHead><TableHead />
              </TableRow></TableHeader>
              <TableBody>
                {data.rows.map((r) => (
                  <TableRow key={r.key}>
                    <TableCell className="whitespace-nowrap">{d(r.last ?? r.trip.created_at)}</TableCell>
                    <TableCell className="whitespace-nowrap">{r.trip.reference}</TableCell>
                    <TableCell>{nm(data.clients, r.client_id)}</TableCell>
                    <TableCell>{r.trip.logistics_vehicles?.registration ?? "—"}</TableCell>
                    <TableCell>{bl(r)}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmt(r.planned)} L</TableCell>
                    <TableCell className="text-right tabular-nums">{r.delivered ? `${fmt(r.delivered)} L` : "—"}</TableCell>
                    <TableCell className={`text-right tabular-nums ${r.variance != null && r.variance < 0 ? "text-destructive" : ""}`}>{r.variance == null ? "—" : `${fmt(r.variance)} L`}</TableCell>
                    <TableCell>{r.pending ? <Badge variant="outline">{r.canConfirm ? t("Camion sur site") : t("En attente du camion")}</Badge> : <Badge className="bg-success/15 text-success">{t("Livré")}</Badge>}</TableCell>
                    <TableCell>{canWrite && r.canConfirm && <Button size="sm" onClick={() => openSite(r)}>{t("Confirmer la réception")}</Button>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
      <Dialog open={!!site} onOpenChange={(o) => { if (!o) setSite(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Réception sur site")} — {site ? nm(data?.clients, site.client_id) : ""}</DialogTitle>
            <DialogDescription>{site?.trip.reference} · {t("Saisissez la quantité réellement livrée par compartiment (au plus le volume chargé).")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {site?.loads.map((l: any) => ( // eslint-disable-line @typescript-eslint/no-explicit-any
              <div key={l.id} className="grid grid-cols-[1fr_8rem] items-center gap-2">
                <label htmlFor={`q-${l.id}`} className="text-sm">{t("Compartiment")} {data?.comps.find((c: any) => c.id === l.compartment_id)?.position ?? "?"} · {nm(data?.products, l.product_id)} · {fmt(l.qty_litres)} L</label> {/* eslint-disable-line @typescript-eslint/no-explicit-any */}
                <Input id={`q-${l.id}`} type="number" min={0} max={l.qty_litres} value={qty[l.id] ?? ""} onChange={(e) => setQty({ ...qty, [l.id]: e.target.value })} />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSite(null)}>{t("Fermer")}</Button>
            <Button disabled={busy} onClick={confirm}>{t("Confirmer")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
};
