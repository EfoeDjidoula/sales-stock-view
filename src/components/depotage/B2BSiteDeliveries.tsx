import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2, Undo2 } from "lucide-react";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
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
  const canFix = can("supplies.validate");
  const [params, setParams] = useSearchParams();
  const view = params.get("b2b_reception") === "history" ? "history" : "pending";
  const setView = (v: string) => setParams((prev) => { const next = new URLSearchParams(prev); next.set("b2b_reception", v); return next; });
  const [target, setTarget] = useState<any>(null); // eslint-disable-line @typescript-eslint/no-explicit-any
  const [reason, setReason] = useState("");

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

  /** Annulation tracée d'une livraison sur site (même principe que les dépotages stations) : le site revient dans « À réceptionner ». */
  const reverse = async () => {
    if (!reason.trim()) return toast.error(t("Un motif est obligatoire"));
    setBusy(true);
    const { error } = await db.rpc("logistics_site_delivery_reverse", { _trip: target.trip.id, _client: target.client_id, _reason: reason.trim() });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(t("Livraison B2B annulée : le site est de nouveau à réceptionner"));
    setTarget(null); setReason(""); qc.invalidateQueries();
  };
  const rows = (data?.rows ?? []).filter((r) => (view === "pending" ? r.pending > 0 : !r.pending));

  return (
    <div className="space-y-3">
    <Tabs value={view} onValueChange={setView}>
      <TabsList aria-label="Suivi des réceptions B2B"><TabsTrigger value="pending">À réceptionner</TabsTrigger><TabsTrigger value="history">Historique & Registre</TabsTrigger></TabsList>
    </Tabs>
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg"><Building2 className="h-5 w-5 text-primary" /> {t("Livraisons sites & chantiers B2B")}</CardTitle>
        <CardDescription>{t("Confirmez ici les quantités livrées sur les sites clients dès que le camion est sur place. Les sites n'ont pas de cuve suivie : aucun stock station n'est modifié.")}</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {isError ? <p role="alert" className="p-4 text-destructive">{t("Erreur lors du chargement des données")}</p>
        : isLoading ? <div className="space-y-2 p-4">{[0, 1].map((i) => <Skeleton key={i} className="h-8 w-full" />)}</div>
        : !rows.length ? <p className="py-8 text-center text-muted-foreground">{view === "pending" ? t("Aucune livraison B2B à réceptionner") : t("Aucune livraison B2B confirmée")}</p>
        : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow>
                {view === "history" && canFix && <TableHead>{t("Action")}</TableHead>}
                <TableHead>{t("Date")}</TableHead><TableHead>{t("Transport")}</TableHead><TableHead>{t("Site client")}</TableHead><TableHead>{t("Camion")}</TableHead><TableHead>BL</TableHead>
                <TableHead className="text-right">{t("Prévu")}</TableHead><TableHead className="text-right">{t("Livré")}</TableHead><TableHead className="text-right">{t("Écart")}</TableHead><TableHead>{t("Statut")}</TableHead><TableHead />
              </TableRow></TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.key}>
                    {view === "history" && canFix && <TableCell><Button size="sm" variant="outline" className="gap-1 text-destructive" onClick={() => setTarget(r)}><Undo2 className="h-4 w-4" />{t("Annuler")}</Button></TableCell>}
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
      <Dialog open={!!target} onOpenChange={(o) => { if (!o) { setTarget(null); setReason(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Annuler ce dépotage B2B")}</DialogTitle>
            <DialogDescription>
              {target?.trip.reference} · {target ? nm(data?.clients, target.client_id) : ""} · {fmt(target?.delivered)} L. {t("La livraison confirmée sera retirée et sa valorisation non facturée supprimée ; l'annulation reste tracée dans l'historique du transport. Le site réapparaîtra dans « À réceptionner » pour ressaisir les bonnes quantités.")}
            </DialogDescription>
          </DialogHeader>
          <Textarea placeholder={t("Motif de l'annulation (obligatoire)")} value={reason} onChange={(e) => setReason(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setTarget(null)}>{t("Fermer")}</Button>
            <Button variant="destructive" disabled={busy} onClick={reverse}>{t("Confirmer l'annulation")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
    </div>
  );
};
