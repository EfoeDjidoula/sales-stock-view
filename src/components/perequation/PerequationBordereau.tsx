import { styledBuffer } from "@/lib/excelStyle";
import { useEffect, useMemo, useState } from "react";
import ExcelJS from "exceljs";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useScope } from "@/hooks/useScope";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Download, FileDown, RefreshCw, AlertTriangle, Send } from "lucide-react";
import { jsPDF } from "@/lib/pdf";
import { summarizeBordereau, missingSetup, inPeriod, collectedRate, peqDifferential, claimTotals } from "@/lib/perequation";
import type { PerequationEntry, Zone } from "@/hooks/usePerequation";

const fmt = (v: number) => Math.round(v).toLocaleString("fr-FR");
const ALL = "__all";
const diffClass = (value: number | null) => value === null ? "text-muted-foreground" : value > 0 ? "text-destructive" : value < 0 ? "text-success" : "text-foreground";
// Resolve document colors from the shared CSS tokens, independently of the active theme.
const reportRgb = (token: string): [number, number, number] => {
  const el = document.createElement("span");
  el.style.color = `hsl(var(--${token}))`;
  document.body.appendChild(el);
  const values = getComputedStyle(el).color.match(/\d+/g)?.slice(0, 3).map(Number);
  el.remove();
  return values?.length === 3 ? [values[0], values[1], values[2]] : [0, 0, 0];
};
const argb = (color: [number, number, number]) => "FF" + color.map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();
type Entry = PerequationEntry & { trip_id?: string | null; vehicle_registration?: string | null; trip_reference?: string | null; source?: string };

interface Props {
  entries: Entry[];
  zones: Zone[];
  stations: { id: string; name: string; zone_id?: string | null; perequation_locality?: string | null }[];
  canEdit: boolean;
  onChanged: () => void;
}

export const PerequationBordereau = ({ entries, zones, stations, canEdit, onChanged }: Props) => {
  const { tenantId, countryId } = useScope();
  const now = new Date();
  const [from, setFrom] = useState(new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10));
  const [to, setTo] = useState(now.toISOString().slice(0, 10));
  const [zone, setZone] = useState(ALL);
  const [busy, setBusy] = useState(false);
  const sName = (id: string) => stations.find((s) => s.id === id)?.name ?? "—";
  const zName = (id: string | null) => (id ? zones.find((z) => z.id === id)?.name ?? "—" : "Sans zone");
  const pName = (p: string) => (p === "gasoil" ? "Gasoil" : "Super");

  const lines = useMemo(() => entries
    .filter((e) => (e.source ?? "manual") === "auto" && inPeriod(e, from, to) && (zone === ALL || e.zone_id === zone))
    .sort((a, b) => a.delivery_date.localeCompare(b.delivery_date)), [entries, from, to, zone]);
  const summary = summarizeBordereau(lines);
  const missing = missingSetup(lines);
  const totL = lines.reduce((s, l) => s + Number(l.quantity_liters), 0);
  const totA = lines.reduce((s, l) => s + Number(l.total_amount), 0);

  const resync = async () => {
    if (!tenantId || !countryId) return;
    setBusy(true);
    const { data, error } = await (supabase as any).rpc("perequation_resync", { _tenant: tenantId, _country: countryId });
    setBusy(false);
    if (error) return toast({ variant: "destructive", title: "Erreur", description: error.message });
    toast({ title: "Péréquation recalculée", description: `${data} dépotage(s) synchronisé(s). Les lignes déjà reçues ne changent pas.` });
    onChanged();
  };

  const setStationZone = async (station: string, z: string) => {
    const { error } = await (supabase as any).rpc("perequation_set_station_zone", { _station: station, _zone: z === "none" ? null : z });
    if (error) return toast({ variant: "destructive", title: "Erreur", description: error.message });
    toast({ title: "Zone de la station enregistrée", description: "Pensez à recalculer pour mettre à jour les lignes à recouvrer." });
    onChanged();
  };

  // Données complémentaires : BE (n°, date), date de chargement, distance de la localité, structures de prix.
  const [extra, setExtra] = useState<{ be: Record<string, { number: string; date: string }>; loaded: Record<string, string | null>; dist: Record<string, number | null>; ps: { effective_date: string; elements: { label: string; super: number; gasoil: number }[] }[] }>({ be: {}, loaded: {}, dist: {}, ps: [] });
  const [extraLoading, setExtraLoading] = useState(true);
  const [extraError, setExtraError] = useState(false);
  const tripIds = useMemo(() => [...new Set(lines.map((l) => l.trip_id).filter(Boolean) as string[])], [lines]);
  useEffect(() => {
    if (!tenantId || !countryId) return;
    let cancelled = false;
    setExtraLoading(true);
    setExtraError(false);
    setExtra({ be: {}, loaded: {}, dist: {}, ps: [] });
    const db = supabase as any;
    (async () => {
      try {
      const [be, tr, loc, ps] = await Promise.all([
        tripIds.length ? db.from("depot_lifting_orders").select("trip_id,number,planned_date,status").eq("tenant_id", tenantId).eq("country_id", countryId).in("trip_id", tripIds) : { data: [] },
        tripIds.length ? db.from("logistics_trips").select("id,loaded_at").eq("tenant_id", tenantId).eq("country_id", countryId).in("id", tripIds) : { data: [] },
        db.from("perequation_localities").select("name,distance_km").eq("tenant_id", tenantId).eq("country_id", countryId),
        db.from("price_structures").select("effective_date,elements").eq("tenant_id", tenantId).eq("country_id", countryId).eq("is_active", true),
      ]);
      if (cancelled) return;
      const error = [be, tr, loc, ps].find((result) => result.error)?.error;
      if (error) throw error;
      const beM: Record<string, { number: string; date: string }> = {};
      (be.data ?? []).filter((b: any) => b.status !== "cancelled").forEach((b: any) => { beM[b.trip_id] = { number: b.number, date: b.planned_date }; });
      const lM: Record<string, string | null> = {}; (tr.data ?? []).forEach((t: any) => { lM[t.id] = t.loaded_at; });
      const dM: Record<string, number | null> = {}; (loc.data ?? []).forEach((x: any) => { dM[String(x.name).toLowerCase()] = x.distance_km; });
      setExtra({ be: beM, loaded: lM, dist: dM, ps: ps.data ?? [] });
      } catch {
        if (!cancelled) { setExtraError(true); toast({ variant: "destructive", title: "Bordereau incomplet", description: "Impossible de charger les données complémentaires. Réessayez en rouvrant cet écran." }); }
      } finally { if (!cancelled) setExtraLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [tenantId, countryId, tripIds]);

  const d = (v?: string | null) => (v ? v.slice(0, 10).split("-").reverse().join("/") : "—");
  const calc = (l: Entry) => peqDifferential(Number(l.quantity_liters), Number(l.rate_per_liter), extraLoading || extraError ? null : collectedRate(extra.ps, l.delivery_date, l.product_type));
  const loc = (l: Entry) => stations.find((s) => s.id === l.station_id)?.perequation_locality ?? null;
  const head = ["N° BE", "N° BL", "Station", "Localité/Ville", "Zone", "Distance (km)", "Tarif (F/L)", "Date BE", "Date chargement", "Date dépotage", "Produit", "Quantité (L)", "Provision frais de transport", "Péréquation collectée suivant structure de prix", "Différentiel transport"];
  const NUM = 11;
  const row = (l: Entry) => {
    const c = calc(l); const t = l.trip_id ?? "";
    const locality = loc(l); const dist = locality ? extra.dist[locality.toLowerCase()] : null;
    return [extra.be[t]?.number ?? "—", l.bl_number ?? "—", sName(l.station_id), loc(l) ?? "—", zName(l.zone_id), dist != null ? fmt(dist) : "—", fmt(Number(l.rate_per_liter)),
      d(extra.be[t]?.date), d(extra.loaded[t]), d(l.delivery_date), pName(l.product_type), fmt(Number(l.quantity_liters)), fmt(c.provision), c.collected === null ? "—" : fmt(c.collected), sign(c.differential)];
  };
  const totals = lines.reduce((a, l) => { const c = calc(l); return { p: a.p + c.provision, c: a.c + (c.collected ?? 0), d: a.d + (c.differential ?? 0) }; }, { p: 0, c: 0, d: 0 });
  const sign = (v: number | null) => v === null ? "—" : (v > 0 ? "+" : "") + fmt(v);
  const incomplete = extraLoading || extraError || lines.some((l) => calc(l).collected === null);
  const collectedTotal = incomplete ? "—" : fmt(totals.c);
  const differentialTotal = incomplete ? null : totals.d;
  const claim = incomplete ? null : claimTotals(lines, calc as never);
  const createClaim = async () => {
    if (!claim || !claim.ids.length || !tenantId || !countryId) return;
    if (!window.confirm(`Créer une réclamation pour ${claim.ids.length} ligne(s) à recouvrer, différentiel ${sign(claim.differential)} FCFA ? Ces lignes seront figées.`)) return;
    setBusy(true);
    const { error } = await (supabase as any).rpc("perequation_claim_action", { _action: "create", _data: { tenant_id: tenantId, country_id: countryId, entry_ids: claim.ids, period_from: from, period_to: to, provision: claim.provision, collected: claim.collected, differential: claim.differential } });
    setBusy(false);
    if (error) return toast({ variant: "destructive", title: "Erreur", description: error.message });
    toast({ title: "Réclamation créée", description: "Suivez-la dans l'onglet « Réclamations »." });
    onChanged();
  };
  const period = `du ${from.split("-").reverse().join("/")} au ${to.split("-").reverse().join("/")}`;

  const exportPdf = async () => {
    if (incomplete) return;
    const positive = reportRgb("report-destructive"), negative = reportRgb("report-success");
    const { default: autoTable } = await import("jspdf-autotable");
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    doc.documentLanguage = "fr";
    const W = doc.internal.pageSize.getWidth();
    doc.setFont("helvetica", "bold"); doc.setFontSize(14);
    doc.text("BORDEREAU DE RÉCLAMATION DE PÉRÉQUATION TRANSPORT", W / 2, 14, { align: "center" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(10);
    doc.text(`Période ${period}${zone !== ALL ? ` — Zone ${zName(zone)}` : ""}`, W / 2, 20, { align: "center" });
    autoTable(doc, {
      startY: 25, head: [head], body: lines.map(row),
      foot: [["", "", "", "", "", "", "", "", "", "", "TOTAL", fmt(totL), fmt(totals.p), collectedTotal, sign(differentialTotal)]],
      styles: { fontSize: 6.2, cellPadding: 1, lineWidth: 0.1 }, theme: "grid",
      didParseCell: (h: any) => { if (h.column.index === 14 && (h.section === "body" || h.section === "foot")) { const v = h.section === "body" ? calc(lines[h.row.index]).differential : totals.d; if (v !== null && v > 0) h.cell.styles.textColor = positive; else if (v !== null && v < 0) h.cell.styles.textColor = negative; h.cell.styles.fontStyle = "bold"; } },
      headStyles: { fillColor: reportRgb("primary") }, footStyles: { fillColor: [235, 235, 235], textColor: 20, fontStyle: "bold" },
      columnStyles: { 5: { halign: "right" }, 6: { halign: "right" }, 11: { halign: "right" }, 12: { halign: "right" }, 13: { halign: "right" }, 14: { halign: "right" } },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let y = (doc as any).lastAutoTable.finalY + 6;
    autoTable(doc, {
      startY: y, head: [["Récapitulatif — Zone", "Produit", "Livraisons", "Volume (L)", "Montant (FCFA)"]],
      body: summary.map((s) => [zName(s.zone_id), pName(s.product_type), String(s.count), fmt(s.litres), fmt(s.amount)]),
      styles: { fontSize: 8, lineWidth: 0.1 }, theme: "grid", headStyles: { fillColor: reportRgb("report-success") }, tableWidth: 150,
      columnStyles: { 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" } },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    y = (doc as any).lastAutoTable.finalY + 14;
    doc.setFontSize(9);
    doc.text("Le Responsable Logistique", 20, y); doc.text("Le Directeur d'Exploitation", W / 2 - 25, y); doc.text("Visa Administration", W - 70, y);
    doc.save(`bordereau-perequation_${from}_${to}.pdf`);
  };

  const exportXlsx = async () => {
    if (incomplete) return;
    const positive = argb(reportRgb("report-destructive")), negative = argb(reportRgb("report-success"));
    const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet("Bordereau péréquation");
    ws.addRow([`Bordereau de réclamation de péréquation transport ${period}`]); ws.addRow([]);
    ws.addRow(head).font = { bold: true };
    const color = (cell: ExcelJS.Cell, v: number | null) => { cell.font = { bold: true, color: { argb: v !== null && v > 0 ? positive : v !== null && v < 0 ? negative : "FF000000" } }; };
    lines.forEach((l) => { const r = row(l); const c = calc(l); const locality = loc(l); const dist = locality ? extra.dist[locality.toLowerCase()] : null;
      const xr = ws.addRow([...r.slice(0, 5), dist ?? null, Number(l.rate_per_liter), ...r.slice(7, 11), Number(l.quantity_liters), c.provision, c.collected, c.differential]);
      color(xr.getCell(15), c.differential); });
    const tr = ws.addRow(["", "", "", "", "", "", "", "", "", "", "TOTAL", totL, totals.p, totals.c, totals.d]); tr.font = { bold: true }; color(tr.getCell(15), totals.d);
    ws.addRow([]); ws.addRow(["Zone", "Produit", "Livraisons", "Volume (L)", "Montant (FCFA)"]).font = { bold: true };
    summary.forEach((s) => ws.addRow([zName(s.zone_id), pName(s.product_type), s.count, s.litres, s.amount]));
    ws.columns.forEach((c, index) => { c.width = index >= 12 ? 25 : index === 2 || index === 3 ? 20 : 16; });
    ws.views = [{ state: "frozen", ySplit: 3, xSplit: 3 }];
    ws.pageSetup = { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
    ws.getRow(3).height = 48;
    const headerColor = argb(reportRgb("primary"));
    ws.getRow(3).eachCell((cell) => { cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: headerColor } }; cell.font = { bold: true, color: { argb: "FFFFFFFF" } }; });
    for (let index = 3; index <= 4 + lines.length; index++) {
      ws.getRow(index).eachCell({ includeEmpty: true }, (cell, column) => {
        cell.alignment = { vertical: "middle", wrapText: true, horizontal: column >= 12 ? "right" : "left" };
        const edge = { style: "thin" as const, color: { argb: "FFD1D5DB" } }; cell.border = { top: edge, bottom: edge, left: edge, right: edge };
        if (index > 3 && column >= 12) cell.numFmt = "#,##0";
      });
    }
    const blob = new Blob([await styledBuffer(wb, { dashboard: false, language: "fr" })], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `bordereau-perequation_${from}_${to}.xlsx`; a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-4">
      <Card className="glass-card"><CardContent className="p-4 grid grid-cols-2 md:grid-cols-7 gap-3 items-end">
        <div className="space-y-1"><Label className="text-xs">Du</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="space-y-1"><Label className="text-xs">Au</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <div className="space-y-1"><Label className="text-xs">Zone</Label>
          <Select value={zone} onValueChange={setZone}><SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value={ALL}>Toutes</SelectItem>{zones.map((z) => <SelectItem key={z.id} value={z.id}>{z.name}</SelectItem>)}</SelectContent></Select></div>
        {canEdit ? <Button variant="outline" onClick={resync} disabled={busy}><RefreshCw className={`h-4 w-4 mr-1 ${busy ? "animate-spin" : ""}`} />Recalculer</Button> : <div />}
        <Button variant="outline" onClick={exportPdf} disabled={!lines.length || incomplete}><FileDown className="h-4 w-4 mr-1" />Bordereau PDF</Button>
        <Button variant="outline" onClick={exportXlsx} disabled={!lines.length || incomplete}><Download className="h-4 w-4 mr-1" />Excel</Button>
        {canEdit && <Button onClick={createClaim} disabled={busy || !claim || !claim.ids.length}><Send className="h-4 w-4 mr-1" />Créer la réclamation{claim?.ids.length ? ` (${claim.ids.length})` : ""}</Button>}
      </CardContent></Card>

      {missing.length > 0 && (
        <Card className="border-amber-500/40 bg-amber-500/5"><CardContent className="p-4 text-sm flex gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
          <span>{missing.length} livraison(s) sans zone ou sans taux sur la période : leur montant est à 0. Rattachez les stations à une zone ci-dessous et vérifiez les taux, puis cliquez sur « Recalculer ».</span>
        </CardContent></Card>
      )}

      {!extraLoading && incomplete && lines.length > 0 && <p role="alert" className="text-sm text-destructive">Bordereau incomplet : données indisponibles ou structure de prix sans taux de péréquation à la date de livraison. Les exports restent désactivés.</p>}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Card className="glass-card"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Livraisons</p><p className="text-xl font-bold">{lines.length}</p></CardContent></Card>
        <Card className="glass-card"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Volume BL éligible</p><p className="text-xl font-bold">{fmt(totL)} L</p></CardContent></Card>
        <Card className="glass-card"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Provision frais de transport</p><p className="text-xl font-bold text-primary">{fmt(totA)} FCFA</p></CardContent></Card>
      </div>

      <Card className="glass-card">
        <CardHeader className="pb-2"><CardTitle className="text-base">Livraisons issues des dépotages</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table className="min-w-[1900px] [&_th]:border [&_th]:border-border [&_td]:border [&_td]:border-border">
            <TableHeader><TableRow>{head.map((h, i) => <TableHead key={h} className={`${i >= NUM || i === 5 || i === 6 ? "text-right" : ""} text-xs whitespace-normal`}>{h}</TableHead>)}<TableHead>Statut</TableHead></TableRow></TableHeader>
            <TableBody>
              {lines.length === 0 && <TableRow><TableCell colSpan={16} className="text-center text-muted-foreground py-6">Aucun dépotage sur la période choisie.</TableCell></TableRow>}
              {lines.map((l) => <TableRow key={l.id}>{row(l).map((v, i) => { const df = calc(l).differential; return <TableCell key={i} className={`${i >= NUM || i === 5 || i === 6 ? "text-right" : ""} ${i === 14 ? `font-semibold ${diffClass(df)}` : ""} text-xs whitespace-nowrap`}>{v}</TableCell>; })}
                <TableCell>{l.status === "received" ? <Badge className="bg-emerald-500/15 text-emerald-500 border-emerald-500/30">Reçu</Badge> : l.status === "claimed" ? <Badge variant="secondary">Réclamé</Badge> : <Badge className="bg-amber-500/15 text-amber-500 border-amber-500/30">À recouvrer</Badge>}</TableCell></TableRow>)}
            </TableBody>
            {lines.length > 0 && <tfoot><TableRow className="font-bold"><TableCell colSpan={11} className="text-right text-xs">TOTAL</TableCell>
              <TableCell className="text-right text-xs">{fmt(totL)}</TableCell><TableCell className="text-right text-xs">{fmt(totals.p)}</TableCell><TableCell className="text-right text-xs">{collectedTotal}</TableCell>
              <TableCell className={`text-right text-xs ${diffClass(differentialTotal)}`}>{sign(differentialTotal)}</TableCell><TableCell /></TableRow></tfoot>}
          </Table>
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardHeader className="pb-2"><CardTitle className="text-base">Rattachement des stations aux zones</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {stations.map((s) => (
            <div key={s.id} className="space-y-1"><Label className="text-xs">{s.name}</Label>
              <Select value={s.zone_id ?? "none"} onValueChange={(v) => setStationZone(s.id, v)} disabled={!canEdit}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="none">— Aucune zone —</SelectItem>{zones.map((z) => <SelectItem key={z.id} value={z.id}>{z.name}</SelectItem>)}</SelectContent>
              </Select></div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
};
