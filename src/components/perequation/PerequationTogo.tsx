import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useScope } from "@/hooks/useScope";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/hooks/useAuth";
import { fetchMyStationIds, restrictToMine } from "@/lib/myStations";
import { format, startOfMonth, endOfMonth, subMonths } from "date-fns";
import { useTenant } from "@/hooks/useTenant";
import { useCountry } from "@/hooks/useCountry";
import { toast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertTriangle, Coins, Download, FileDown, MapPin, Truck } from "lucide-react";
import { gpsText, togoLine, togoMissing, togoTotals, togoZoneSummary, type TogoRow } from "@/lib/perequationTogo";
import { exportTogoPdf, exportTogoXlsx } from "@/lib/perequationTogoExport";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
const fmt = (v: number | null) => (v == null ? "—" : Math.round(v).toLocaleString("fr-FR"));
const netClass = (v: number | null) => (v == null || v === 0 ? "" : v > 0 ? "text-destructive" : "text-success");
const ALL = "__all";
const monthStart = () => format(startOfMonth(subMonths(new Date(), 1)), "yyyy-MM-dd");
const monthEnd = () => format(endOfMonth(subMonths(new Date(), 1)), "yyyy-MM-dd");

export const PerequationTogo = () => {
  const { tenantId, countryId } = useScope();
  const { tenant } = useTenant();
  const { country } = useCountry();
  const { can } = usePermissions();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(monthEnd());
  const [zone, setZone] = useState(ALL);
  const [kind, setKind] = useState(ALL);
  const [newRate, setNewRate] = useState({ rate: "15", date: new Date().toISOString().slice(0, 10) });
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const bordereau = useQuery({
    queryKey: ["peq-togo", tenantId, countryId, from, to],
    enabled: !!tenantId && !!countryId && !!from && !!to && from <= to && can("perequation.view"),
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await db.rpc("perequation_togo_bordereau", { _tenant: tenantId, _country: countryId, _from: from, _to: to });
      if (error) throw error;
      return (data ?? []) as TogoRow[];
    },
  });
  const ref = useQuery({
    queryKey: ["peq-togo-ref", tenantId, countryId, user?.id],
    enabled: !!tenantId && !!countryId && !!user && can("perequation.view"),
    queryFn: async () => {
      const sc = <Q,>(q: Q) => (q as any).eq("tenant_id", tenantId).eq("country_id", countryId) as Q; // eslint-disable-line @typescript-eslint/no-explicit-any
      const [z, r, c, s, cl] = await Promise.all([
        sc(db.from("perequation_zones").select("id,name,description")).order("name"),
        sc(db.from("perequation_rates").select("zone_id,product_type,rate_per_liter,effective_from")).order("effective_from", { ascending: false }),
        sc(db.from("perequation_collected_rates").select("id,rate_per_liter,effective_from")).order("effective_from", { ascending: false }),
        sc(db.from("stations").select("id,name,perequation_locality,location,zone_id,gps_lat,gps_lng")).order("name"),
        sc(db.from("clients").select("id,name,perequation_locality,zone_id,gps_lat,gps_lng")).order("name"),
      ]);
      const err = [z, r, c, s, cl].find((x) => x.error)?.error;
      if (err) throw err;
      const mine = user ? await fetchMyStationIds(user.id) : new Set<string>();
      return { zones: z.data ?? [], rates: r.data ?? [], collected: c.data ?? [], stations: restrictToMine(s.data ?? [], mine), clients: mine ? [] : cl.data ?? [] };
    },
  });

  const lines = useMemo(() => (bordereau.data ?? []).map(togoLine)
    .filter((l) => (zone === ALL || l.zone_id === zone) && (kind === ALL || l.destination_type === kind)), [bordereau.data, zone, kind]);
  const totals = togoTotals(lines);
  const missing = togoMissing(lines);
  const incomplete = missing.zone + missing.rate + missing.collected > 0;
  const blocked = incomplete || missing.gps > 0 || from > to || !!bordereau.error;
  const zones = ref.data?.zones ?? [];
  const zoneName = (id: string | null) => zones.find((z: { id: string }) => z.id === id)?.name ?? "—";
  const meta = { company: country?.legal_name || tenant?.name || "", from, to };

  const addCollected = async () => {
    const rate = Number(newRate.rate);
    if (!newRate.rate.trim() || !Number.isFinite(rate) || rate < 0 || !newRate.date || !can("perequation.edit") || saving) return;
    setSaving(true);
    const { error } = await db.from("perequation_collected_rates").insert({ tenant_id: tenantId, country_id: countryId, rate_per_liter: rate, effective_from: newRate.date, created_by: user?.id });
    setSaving(false);
    if (error) { toast({ variant: "destructive", title: "Enregistrement refusé", description: error.message }); return; }
    toast({ title: "Taux collecté enregistré" });
    qc.invalidateQueries({ queryKey: ["peq-togo-ref"] }); qc.invalidateQueries({ queryKey: ["peq-togo"] });
  };

  const [zf, setZf] = useState({ zone: "new", name: "", localities: "", sup: "", gas: "", date: format(new Date(), "yyyy-MM-dd") });
  const addZoneRates = async () => {
    if (!can("perequation.edit") || saving || !user) return;
    const sup = zf.sup.trim() ? Number(zf.sup) : null, gas = zf.gas.trim() ? Number(zf.gas) : null;
    if ((sup === null && gas === null) || [sup, gas].some((v) => v !== null && (!Number.isFinite(v) || v < 0)) || !zf.date) {
      toast({ variant: "destructive", title: "Saisie incomplète", description: "Indiquez au moins un taux positif et une date d'effet." }); return;
    }
    if (zf.zone === "new" && !zf.name.trim()) { toast({ variant: "destructive", title: "Nom de zone requis" }); return; }
    setSaving(true);
    let zoneId = zf.zone;
    if (zf.zone === "new") {
      const { data, error } = await db.from("perequation_zones").insert({ tenant_id: tenantId, country_id: countryId, name: zf.name.trim(), description: zf.localities.trim() || null, created_by: user.id }).select("id").single();
      if (error) { setSaving(false); toast({ variant: "destructive", title: "Zone refusée", description: error.message }); return; }
      zoneId = data.id;
    }
    const rows = ([["super", sup], ["gasoil", gas]] as const).filter(([, v]) => v !== null)
      .map(([pt, v]) => ({ tenant_id: tenantId, country_id: countryId, zone_id: zoneId, product_type: pt, rate_per_liter: v, effective_from: zf.date, created_by: user.id }));
    const { error } = await db.from("perequation_rates").insert(rows);
    setSaving(false);
    if (error) { toast({ variant: "destructive", title: "Taux refusés", description: error.message }); return; }
    toast({ title: zf.zone === "new" ? "Zone et taux enregistrés" : "Nouveaux taux enregistrés" });
    setZf({ ...zf, zone: "new", name: "", localities: "", sup: "", gas: "" });
    qc.invalidateQueries({ queryKey: ["peq-togo-ref"] }); qc.invalidateQueries({ queryKey: ["peq-togo"] });
  };

  const exportFile = async (type: "pdf" | "xlsx") => {
    if (blocked || !lines.length || !can("perequation.export")) return;
    setExporting(true);
    try {
      if (type === "pdf") await exportTogoPdf(lines, meta); else await exportTogoXlsx(lines, meta);
    } catch (error) {
      toast({ variant: "destructive", title: "Export indisponible", description: (error as Error).message });
    } finally { setExporting(false); }
  };

  const kpis = [
    { label: "Volume déclaré (A)", value: `${fmt(totals.litres)} L` },
    { label: "Transport réel supporté (C)", value: `${fmt(incomplete ? null : totals.supported)} FCFA` },
    { label: "Différentiel collecté (D)", value: `${fmt(incomplete ? null : totals.collected)} FCFA` },
    { label: totals.net < 0 ? "Solde net F — créance à recouvrer" : "Solde net F — à reverser", value: `${fmt(incomplete ? null : totals.net)} FCFA`, cls: incomplete ? "" : netClass(totals.net) },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <h2 className="text-xl font-semibold">Péréquation transport — Togo</h2>
      {ref.error && <p className="text-destructive" role="alert">Référentiel indisponible : {(ref.error as Error).message}</p>}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <Card key={k.label} className="glass-card">
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">{k.label}</CardTitle></CardHeader>
            <CardContent><p className={`text-xl font-bold break-words ${k.cls ?? ""}`}>{bordereau.isLoading || bordereau.error ? "—" : k.value}</p></CardContent>
          </Card>
        ))}
      </div>

      <Tabs defaultValue="bordereau" className="space-y-4">
        <TabsList className="bg-secondary">
          <TabsTrigger value="bordereau"><Truck className="w-4 h-4 mr-2" />Fiche de déclaration</TabsTrigger>
          <TabsTrigger value="zones"><Coins className="w-4 h-4 mr-2" />Synthèse par zone</TabsTrigger>
          <TabsTrigger value="grid"><MapPin className="w-4 h-4 mr-2" />Grille & taux</TabsTrigger>
          <TabsTrigger value="sites"><MapPin className="w-4 h-4 mr-2" />Sites livrés</TabsTrigger>
        </TabsList>

        <TabsContent value="bordereau" className="space-y-4">
          <Card className="glass-card">
            <CardContent className="pt-6 flex flex-wrap gap-4 items-end">
              <div><Label>Du</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
              <div><Label>Au</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
              <div className="w-40"><Label>Zone</Label>
                <Select value={zone} onValueChange={setZone}><SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value={ALL}>Toutes</SelectItem>{zones.map((z: { id: string; name: string }) => <SelectItem key={z.id} value={z.id}>{z.name}</SelectItem>)}</SelectContent></Select></div>
              <div className="w-40"><Label>Sites</Label>
                <Select value={kind} onValueChange={setKind}><SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value={ALL}>Tous</SelectItem><SelectItem value="station">Stations</SelectItem><SelectItem value="client">Clients B2B</SelectItem></SelectContent></Select></div>
              <div className="flex gap-2 ml-auto">
                <Button variant="outline" disabled={blocked || !lines.length || exporting || !can("perequation.export")} onClick={() => exportFile("xlsx")}><Download className="w-4 h-4 mr-2" />Excel</Button>
                <Button variant="outline" disabled={blocked || !lines.length || exporting || !can("perequation.export")} onClick={() => exportFile("pdf")}><FileDown className="w-4 h-4 mr-2" />PDF</Button>
              </div>
            </CardContent>
          </Card>
          {incomplete && (
            <div className="flex items-center gap-2 text-sm text-warning"><AlertTriangle className="w-4 h-4" />
              Export bloqué : {missing.zone} ligne(s) sans zone, {missing.rate} sans taux de transport, {missing.collected} sans taux collecté.</div>
          )}
          {missing.gps > 0 && <p className="text-sm text-warning">Export bloqué : {missing.gps} ligne(s) sans coordonnées GPS confirmées.</p>}
          {from > to && <p className="text-sm text-destructive">La date de début doit précéder la date de fin.</p>}
          <Card className="glass-card"><CardContent className="pt-6 overflow-x-auto">
            <Table>
              <TableHeader><TableRow>
                {["Date", "N° BE", "N° BL", "Camion", "Site livré", "Localité", "Zone", "GPS", "Produit", "Quantité (A)", "Taux B", "Supporté C", "Collecté D", "Solde F"].map((h) => <TableHead key={h} className="whitespace-nowrap">{h}</TableHead>)}
              </TableRow></TableHeader>
              <TableBody>
                {bordereau.isLoading && <TableRow><TableCell colSpan={14} className="text-center text-muted-foreground">Chargement…</TableCell></TableRow>}
                {bordereau.error && <TableRow><TableCell colSpan={14} className="text-center text-destructive">{(bordereau.error as Error).message}</TableCell></TableRow>}
                {!bordereau.isLoading && !bordereau.error && !lines.length && <TableRow><TableCell colSpan={14} className="text-center text-muted-foreground">Aucune livraison confirmée sur la période.</TableCell></TableRow>}
                {lines.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="whitespace-nowrap">{l.delivery_date.split("-").reverse().join("/")}</TableCell>
                    <TableCell>{l.be_number ?? "—"}</TableCell><TableCell>{l.bl_number ?? "—"}</TableCell><TableCell>{l.truck ?? "—"}</TableCell>
                    <TableCell className="whitespace-nowrap">{l.site} {l.destination_type === "client" && <Badge variant="outline" className="ml-1">B2B</Badge>}</TableCell>
                    <TableCell>{l.locality ?? "—"}</TableCell><TableCell>{l.zone ?? "—"}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs">{gpsText(l.gps_lat, l.gps_lng) || "—"}</TableCell>
                    <TableCell>{l.product === "gasoil" ? "Gasoil" : "Super"}</TableCell>
                    <TableCell className="text-right">{fmt(l.quantity)}</TableCell>
                    <TableCell className="text-right">{l.transport_rate ?? "—"}</TableCell>
                    <TableCell className="text-right">{fmt(l.supported)}</TableCell>
                    <TableCell className="text-right">{fmt(l.collected)}</TableCell>
                    <TableCell className={`text-right font-medium ${netClass(l.net)}`}>{fmt(l.net)}</TableCell>
                  </TableRow>
                ))}
                {lines.length > 0 && (
                  <TableRow className="font-bold">
                    <TableCell colSpan={9}>TOTAL</TableCell><TableCell className="text-right">{fmt(totals.litres)}</TableCell><TableCell />
                    <TableCell className="text-right">{fmt(totals.supported)}</TableCell><TableCell className="text-right">{fmt(totals.collected)}</TableCell>
                    <TableCell className={`text-right ${netClass(totals.net)}`}>{fmt(totals.net)}</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <p className="text-xs text-muted-foreground mt-3">C = A × B · D = A × E (taux collecté) · F = D − C. Solde positif en rouge (excédent à reverser), négatif en vert (créance à recouvrer).</p>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="zones">
          <Card className="glass-card"><CardContent className="pt-6 overflow-x-auto">
            <Table>
              <TableHeader><TableRow>{["Zone", "Taux B", "Volume (L)", "Supporté C", "Collecté D", "Solde F"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
              <TableBody>{togoZoneSummary(lines).map((z) => (
                <TableRow key={`${z.zone}${z.rate}`}><TableCell>{z.zone}</TableCell><TableCell>{z.rate ?? "—"}</TableCell>
                  <TableCell className="text-right">{fmt(z.litres)}</TableCell><TableCell className="text-right">{fmt(z.supported)}</TableCell>
                  <TableCell className="text-right">{fmt(z.collected)}</TableCell><TableCell className={`text-right ${netClass(z.net)}`}>{fmt(z.net)}</TableCell></TableRow>
              ))}</TableBody>
            </Table>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="grid" className="space-y-4">
          <Card className="glass-card">
            <CardHeader><CardTitle className="text-base">Taux de transport réel par zone (B)</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto"><Table>
              <TableHeader><TableRow><TableHead>Zone</TableHead><TableHead>Localités</TableHead><TableHead>Super</TableHead><TableHead>Gasoil</TableHead><TableHead>En vigueur depuis</TableHead></TableRow></TableHeader>
              <TableBody>{zones.map((z: { id: string; name: string; description: string | null }) => {
                const rr = (pt: string) => (ref.data?.rates ?? []).find((r: { zone_id: string; product_type: string; effective_from: string }) => r.zone_id === z.id && r.product_type === pt && r.effective_from <= format(new Date(), "yyyy-MM-dd"));
                return <TableRow key={z.id}><TableCell>{z.name}</TableCell><TableCell>{z.description}</TableCell><TableCell>{rr("super")?.rate_per_liter ?? "—"}</TableCell><TableCell>{rr("gasoil")?.rate_per_liter ?? "—"}</TableCell><TableCell>{rr("gasoil")?.effective_from?.split("-").reverse().join("/") ?? "—"}</TableCell></TableRow>;
              })}</TableBody>
            </Table>
            {can("perequation.edit") && (
              <div className="mt-4 border-t pt-4 space-y-3">
                <p className="text-sm font-medium">Ajouter une zone ou de nouveaux taux</p>
                <div className="flex flex-wrap gap-3 items-end">
                  <div className="w-48"><Label>Zone</Label>
                    <Select value={zf.zone} onValueChange={(v) => setZf({ ...zf, zone: v })}><SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="new">+ Nouvelle zone</SelectItem>{zones.map((z: { id: string; name: string }) => <SelectItem key={z.id} value={z.id}>{z.name}</SelectItem>)}</SelectContent></Select></div>
                  {zf.zone === "new" && <>
                    <div><Label>Nom de la zone</Label><Input placeholder="Zone 4" value={zf.name} onChange={(e) => setZf({ ...zf, name: e.target.value })} /></div>
                    <div className="min-w-56"><Label>Localité(s)</Label><Input placeholder="Atakpamé, Notsé" value={zf.localities} onChange={(e) => setZf({ ...zf, localities: e.target.value })} /></div>
                  </>}
                  <div className="w-32"><Label>Super (FCFA/L)</Label><Input type="number" min={0} step="0.01" value={zf.sup} onChange={(e) => setZf({ ...zf, sup: e.target.value })} /></div>
                  <div className="w-32"><Label>Gasoil (FCFA/L)</Label><Input type="number" min={0} step="0.01" value={zf.gas} onChange={(e) => setZf({ ...zf, gas: e.target.value })} /></div>
                  <div><Label>Date d'effet</Label><Input type="date" value={zf.date} onChange={(e) => setZf({ ...zf, date: e.target.value })} /></div>
                  <Button disabled={saving} onClick={addZoneRates}>Enregistrer</Button>
                </div>
              </div>
            )}
            </CardContent>
          </Card>
          <Card className="glass-card">
            <CardHeader><CardTitle className="text-base">Taux de différentiel collecté (E)</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <Table><TableHeader><TableRow><TableHead>En vigueur depuis</TableHead><TableHead>Taux (FCFA/L)</TableHead></TableRow></TableHeader>
                <TableBody>{(ref.data?.collected ?? []).map((c: { id: string; effective_from: string; rate_per_liter: number }) => <TableRow key={c.id}><TableCell>{c.effective_from.split("-").reverse().join("/")}</TableCell><TableCell>{c.rate_per_liter}</TableCell></TableRow>)}</TableBody></Table>
              {can("perequation.edit") && (
                <div className="flex flex-wrap gap-3 items-end">
                  <div><Label>Nouveau taux (FCFA/L)</Label><Input type="number" min={0} step="0.01" value={newRate.rate} onChange={(e) => setNewRate({ ...newRate, rate: e.target.value })} /></div>
                  <div><Label>Date d'effet</Label><Input type="date" value={newRate.date} onChange={(e) => setNewRate({ ...newRate, date: e.target.value })} /></div>
                  <Button disabled={saving} onClick={addCollected}>Enregistrer</Button>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="sites">
          <Card className="glass-card"><CardContent className="pt-6 overflow-x-auto">
            <Table>
              <TableHeader><TableRow><TableHead>Site</TableHead><TableHead>Type</TableHead><TableHead>Localité</TableHead><TableHead>Zone</TableHead><TableHead>GPS</TableHead></TableRow></TableHeader>
              <TableBody>
                {[...(ref.data?.stations ?? []).map((s: Record<string, unknown>) => ({ ...s, t: "Station" })), ...(ref.data?.clients ?? []).map((c: Record<string, unknown>) => ({ ...c, t: "Client B2B" }))]
                  .map((s: Record<string, any>) => ( // eslint-disable-line @typescript-eslint/no-explicit-any
                    <TableRow key={s.id}><TableCell>{s.name}</TableCell><TableCell><Badge variant="outline">{s.t}</Badge></TableCell>
                      <TableCell>{s.perequation_locality ?? s.location ?? "—"}</TableCell><TableCell>{zoneName(s.zone_id)}</TableCell>
                      <TableCell className="text-xs">{gpsText(s.gps_lat, s.gps_lng) || "—"}</TableCell></TableRow>
                  ))}
              </TableBody>
            </Table>
          </CardContent></Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};
