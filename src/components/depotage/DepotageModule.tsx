import { lazy, Suspense, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
const ReceptionModule = lazy(() => import("@/components/logistics/LogisticsModule").then(m => ({ default: m.LogisticsModule })));
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Undo2 } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { ArrowRight, Building2, Droplets, Truck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useScope } from "@/hooks/useScope";
import { useLanguage } from "@/hooks/useLanguage";
import { depotageReceptions, receptionPages } from "@/lib/depotageReceptions";
import { B2BSiteDeliveries } from "./B2BSiteDeliveries";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const db = supabase as any;
const fmt = (n: number | null | undefined) => (n == null ? "—" : Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, " "));

/** Ouvre l'onglet Logistique (demandes d'appro → réception avec jauges). */
export const openDischarges = () => {
  const url = new URL(window.location.href);
  url.searchParams.set("reception", "pending");
  window.history.replaceState(window.history.state, "", url);
  window.dispatchEvent(new CustomEvent("lumatek:open-tab", { detail: "depotage" }));
  window.dispatchEvent(new Event("lumatek:open-reception"));
};
const openLogistics = openDischarges;

/**
 * Dépotages : source unique = réceptions validées de la Logistique (jauges avant/après, BL, chauffeur).
 * Ce sont elles qui alimentent automatiquement la saisie des index et le stock officiel.
 */
export const DepotageModule = () => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const { scopeQuery, tenantId, countryId } = useScope();
  const { can } = usePermissions();
  const canFix = can("supplies.validate");
  const qc = useQueryClient();
  const [target, setTarget] = useState<any>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [params, setParams] = useSearchParams();
  const mode = params.get("depotage_type") === "b2b" ? "b2b" : "stations";
  const setMode = (v: string) => setParams(prev => { const next = new URLSearchParams(prev); next.set("depotage_type", v); return next; });
  const [receiving, setReceiving] = useState(params.get("reception") !== "history");
  const setReception = (v: string) => { setReceiving(v === "pending"); setParams(prev => { const next = new URLSearchParams(prev); next.set("reception", v); return next; }); };
  useEffect(() => { const on = () => setReception("pending"); window.addEventListener("lumatek:open-reception", on); return () => window.removeEventListener("lumatek:open-reception", on); }, []);
  const reverse = async () => {
    if (!reason.trim()) return toast.error(t("Un motif est obligatoire"));
    setBusy(true);
    const { error } = target.kind === "discharge"
      ? await db.rpc("logistics_discharge_reverse", { _id: target.id, _reason: reason.trim() })
      : await db.rpc("supply_reception_reverse", { _id: target.id, _reason: reason.trim() });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(t("Dépotage annulé et stock corrigé"));
    setTarget(null); setReason("");
    qc.invalidateQueries();
  };

  const { data: assigned = true } = useQuery({
    queryKey: ["my-station-assignments", user?.id], enabled: !!user,
    queryFn: async () => {
      if (!user) return true;
      const { data, error } = await db.from("station_assignments").select("station_id").eq("user_id", user.id).limit(1);
      if (error) throw error;
      return (data ?? []).length > 0;
    },
  });
  const { data: receptions = [], isLoading, isError } = useQuery({
    queryKey: ["depotage-receptions", tenantId, countryId, user?.id],
    enabled: !!user && !!tenantId,
    refetchInterval: 30000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      if (!user) return [];
      const [supplies, discharges, notes, products, assignments] = await Promise.all([
        receptionPages((from, to) => scopeQuery(db.from("supply_requests").select("id, station_id, reference, received_at, qty_loaded, qty_received, gauge_before, gauge_after, bl_number, driver_name, vehicle_registration, stations(name), tanks(name), petroleum_products(name)")).eq("status", "received").order("received_at", { ascending: false }).order("id").range(from, to)),
        receptionPages((from, to) => scopeQuery(db.from("logistics_discharges").select("*, stations(name), tanks(name), logistics_trips(reference,supply_request_id,logistics_vehicles!logistics_trips_truck_id_fkey(registration),logistics_drivers(full_name))")).order("discharge_date", { ascending: false }).order("id").range(from, to)),
        receptionPages((from, to) => scopeQuery(db.from("logistics_delivery_notes").select("trip_id,station_id,number,snapshot")).order("id").range(from, to)),
        receptionPages((from, to) => scopeQuery(db.from("petroleum_products").select("id,name")).order("id").range(from, to)),
        receptionPages((from, to) => db.from("station_assignments").select("station_id").eq("user_id", user.id).order("station_id").range(from, to)),
      ]);
      return depotageReceptions(supplies, discharges, notes, products, assignments.length ? new Set(assignments.map((a) => a.station_id)) : null);
    },
  });

  const activeMode = assigned ? "stations" : mode;

  return (
    <Tabs value={activeMode} onValueChange={setMode} className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-display font-semibold">{t("Gestion des dépotages")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("Les dépotages proviennent des réceptions validées en Logistique ; ils sont repris automatiquement dans la saisie des index et le stock.")}
          </p>
        </div>
        {activeMode === "stations" && <Button className="gap-2" onClick={openLogistics}>
          <Truck className="h-4 w-4" /> {t("Saisir une réception")} <ArrowRight className="h-4 w-4" />
        </Button>}
      </div>

      <TabsList aria-label={t("Type de dépotage")} className="max-w-full">
        <TabsTrigger value="stations" className="gap-2"><Droplets className="h-4 w-4" />{t("Dépotages stations")}</TabsTrigger>
        {!assigned && <TabsTrigger value="b2b" className="gap-2"><Building2 className="h-4 w-4" />{t("Dépotages B2B")}</TabsTrigger>}
      </TabsList>

      <TabsContent value="stations">
      <Tabs value={receiving ? "pending" : "history"} onValueChange={setReception}>
        <TabsList aria-label="Suivi des réceptions station"><TabsTrigger value="pending">À réceptionner</TabsTrigger><TabsTrigger value="history">Historique & Registre</TabsTrigger></TabsList>
        <TabsContent value="pending"><p className="text-sm text-muted-foreground mb-3">Retrouvez vos chargements attendus et réceptionnez chaque compartiment à l’arrivée du camion. Votre registre reste dans Historique & Registre.</p><Suspense fallback={<Skeleton className="h-64" />}><ReceptionModule dischargesOnly /></Suspense></TabsContent>
        <TabsContent value="history">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg"><Droplets className="h-5 w-5 text-primary" /> {t("Réceptions validées")}</CardTitle>
          <CardDescription>{t("Logistique → Demandes d'appro. → Réception : jauges avant / après, quantité reçue et écart.")}</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isError ? (
            <p role="alert" className="p-4 text-destructive">{t("Erreur lors du chargement des données")}</p>
          ) : isLoading ? (
            <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-8 w-full" />)}</div>
          ) : receptions.length === 0 ? (
            <div className="py-10 text-center text-muted-foreground">
              <Droplets className="mx-auto mb-3 h-10 w-10 opacity-50" />
              <p>{t("Aucune réception validée")}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {canFix && <TableHead>{t("Action")}</TableHead>}
                    <TableHead>{t("Date")}</TableHead>
                    <TableHead>{t("Référence")}</TableHead>
                    <TableHead>{t("Station")}</TableHead>
                    <TableHead>{t("Cuve")}</TableHead>
                    <TableHead>{t("Produit")}</TableHead>
                    <TableHead>{t("Camion")}</TableHead>
                    <TableHead>BL</TableHead>
                    <TableHead className="text-right">{t("Dépotage (BL chargé)")}</TableHead>
                    <TableHead className="text-right">{t("Jauge avant")}</TableHead>
                    <TableHead className="text-right">{t("Jauge après")}</TableHead>
                    <TableHead className="text-right">{t("Constatée")}</TableHead>
                    <TableHead className="text-right">{t("Écart camion")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {receptions.map((r: any) => (
                    <TableRow key={r.id}>
                      {canFix && <TableCell>{r.canReverse && <Button size="sm" variant="outline" className="gap-1 text-destructive" onClick={() => setTarget(r)}><Undo2 className="h-4 w-4" />{t("Annuler")}</Button>}</TableCell>}
                      <TableCell className="whitespace-nowrap">{r.received_at ? format(new Date(r.received_at), "dd MMM yyyy HH:mm", { locale: fr }) : "—"}</TableCell>
                      <TableCell className="font-medium">{r.reference}</TableCell>
                      <TableCell>{r.stations?.name ?? "—"}</TableCell>
                      <TableCell>{r.tanks?.name ?? "—"}</TableCell>
                      <TableCell>{r.petroleum_products?.name ?? "—"}</TableCell>
                      <TableCell>{r.vehicle_registration ?? "—"}{r.driver_name ? ` · ${r.driver_name}` : ""}</TableCell>
                      <TableCell>{r.bl_number ?? "—"}</TableCell>
                      <TableCell className="text-right tabular-nums font-semibold">{fmt(Number(r.qty_loaded) > 0 ? r.qty_loaded : r.qty_received)} L</TableCell>
                      <TableCell className="text-right tabular-nums">{fmt(r.gauge_before)} L</TableCell>
                      <TableCell className="text-right tabular-nums">{fmt(r.gauge_after)} L</TableCell>
                      <TableCell className="text-right tabular-nums">{fmt(r.qty_received)} L</TableCell>
                      {(() => { const gap = Number(r.qty_loaded) > 0 ? (Number(r.qty_received) || 0) - Number(r.qty_loaded) : 0; return <TableCell className={`text-right tabular-nums font-semibold ${gap ? "text-warning" : ""}`}>{fmt(gap)} L</TableCell>; })()}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
      </TabsContent></Tabs>
      </TabsContent>
      {!assigned && <TabsContent value="b2b"><B2BSiteDeliveries /></TabsContent>}

      <Dialog open={!!target} onOpenChange={(o) => { if (!o) { setTarget(null); setReason(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Annuler ce dépotage")}</DialogTitle>
            <DialogDescription>
              {target?.reference} · {target?.tanks?.name} · {fmt(Number(target?.qty_loaded) > 0 ? target?.qty_loaded : target?.qty_received)} L. {target?.kind === "discharge" ? t("Le stock de la cuve sera diminué du volume BL par un ajustement tracé. Le compartiment réapparaîtra dans « À réceptionner » pour que le gérant reprenne la réception en cuve avec les bonnes données.") : t("Le stock de la cuve sera diminué d'autant par un ajustement tracé ; l'opération reste visible dans l'historique. Ressaisissez ensuite la bonne réception en Logistique si nécessaire.")}
            </DialogDescription>
          </DialogHeader>
          <Textarea placeholder={t("Motif de l'annulation (obligatoire)")} value={reason} onChange={(e) => setReason(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setTarget(null)}>{t("Fermer")}</Button>
            <Button variant="destructive" disabled={busy} onClick={reverse}>{t("Confirmer l'annulation")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </Tabs>
  );
};
