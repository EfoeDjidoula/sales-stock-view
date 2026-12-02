import { useMemo, useState } from "react";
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
import { Download, FileDown, RefreshCw, AlertTriangle } from "lucide-react";
import { jsPDF } from "@/lib/pdf";
import { summarizeBordereau, missingSetup, inPeriod } from "@/lib/perequation";
import type { PerequationEntry, Zone } from "@/hooks/usePerequation";

const fmt = (v: number) => Math.round(v).toLocaleString("fr-FR");
const ALL = "__all";
type Entry = PerequationEntry & { vehicle_registration?: string | null; trip_reference?: string | null; source?: string };

interface Props {
  entries: Entry[];
  zones: Zone[];
  stations: { id: string; name: string; zone_id?: string | null }[];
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

  const head = ["Date", "N° BL", "Transport", "Camion", "Station", "Zone", "Produit", "Volume BL (L)", "Taux (F/L)", "Montant (FCFA)"];
  const row = (l: Entry) => [l.delivery_date.split("-").reverse().join("/"), l.bl_number ?? "—", l.trip_reference ?? "—", l.vehicle_registration ?? "—",
    sName(l.station_id), zName(l.zone_id), pName(l.product_type), fmt(Number(l.quantity_liters)), fmt(Number(l.rate_per_liter)), fmt(Number(l.total_amount))];
  const period = `du ${from.split("-").reverse().join("/")} au ${to.split("-").reverse().join("/")}`;

  const exportPdf = async () => {
    const { default: autoTable } = await import("jspdf-autotable");
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const W = doc.internal.pageSize.getWidth();
    doc.setFont("helvetica", "bold"); doc.setFontSize(14);
    doc.text("BORDEREAU DE RÉCLAMATION DE PÉRÉQUATION TRANSPORT", W / 2, 14, { align: "center" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(10);
    doc.text(`Période ${period}${zone !== ALL ? ` — Zone ${zName(zone)}` : ""}`, W / 2, 20, { align: "center" });
    autoTable(doc, {
      startY: 25, head: [head], body: lines.map(row),
      foot: [["", "", "", "", "", "", "TOTAL", fmt(totL), "", fmt(totA)]],
      styles: { fontSize: 7.5, cellPadding: 1.5, lineWidth: 0.1 }, theme: "grid",
      headStyles: { fillColor: [0, 87, 184] }, footStyles: { fillColor: [235, 235, 235], textColor: 20, fontStyle: "bold" },
      columnStyles: { 7: { halign: "right" }, 8: { halign: "right" }, 9: { halign: "right" } },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let y = (doc as any).lastAutoTable.finalY + 6;
    autoTable(doc, {
      startY: y, head: [["Récapitulatif — Zone", "Produit", "Livraisons", "Volume (L)", "Montant (FCFA)"]],
      body: summary.map((s) => [zName(s.zone_id), pName(s.product_type), String(s.count), fmt(s.litres), fmt(s.amount)]),
      styles: { fontSize: 8, lineWidth: 0.1 }, theme: "grid", headStyles: { fillColor: [106, 184, 21] }, tableWidth: 150,
      columnStyles: { 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" } },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    y = (doc as any).lastAutoTable.finalY + 14;
    doc.setFontSize(9);
    doc.text("Le Responsable Logistique", 20, y); doc.text("Le Directeur d'Exploitation", W / 2 - 25, y); doc.text("Visa Administration", W - 70, y);
    doc.save(`bordereau-perequation_${from}_${to}.pdf`);
  };

  const exportXlsx = async () => {
    const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet("Bordereau péréquation");
    ws.addRow([`Bordereau de réclamation de péréquation transport ${period}`]); ws.addRow([]);
    ws.addRow(head).font = { bold: true };
    lines.forEach((l) => { const r = row(l); ws.addRow([...r.slice(0, 7), Number(l.quantity_liters), Number(l.rate_per_liter), Number(l.total_amount)]); });
    ws.addRow(["", "", "", "", "", "", "TOTAL", totL, "", totA]).font = { bold: true };
    ws.addRow([]); ws.addRow(["Zone", "Produit", "Livraisons", "Volume (L)", "Montant (FCFA)"]).font = { bold: true };
    summary.forEach((s) => ws.addRow([zName(s.zone_id), pName(s.product_type), s.count, s.litres, s.amount]));
    ws.columns.forEach((c) => { c.width = 16; });
    const blob = new Blob([await wb.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `bordereau-perequation_${from}_${to}.xlsx`; a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-4">
      <Card className="glass-card"><CardContent className="p-4 grid grid-cols-2 md:grid-cols-6 gap-3 items-end">
        <div className="space-y-1"><Label className="text-xs">Du</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="space-y-1"><Label className="text-xs">Au</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <div className="space-y-1"><Label className="text-xs">Zone</Label>
          <Select value={zone} onValueChange={setZone}><SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value={ALL}>Toutes</SelectItem>{zones.map((z) => <SelectItem key={z.id} value={z.id}>{z.name}</SelectItem>)}</SelectContent></Select></div>
        {canEdit ? <Button variant="outline" onClick={resync} disabled={busy}><RefreshCw className={`h-4 w-4 mr-1 ${busy ? "animate-spin" : ""}`} />Recalculer</Button> : <div />}
        <Button variant="outline" onClick={exportPdf} disabled={!lines.length}><FileDown className="h-4 w-4 mr-1" />Bordereau PDF</Button>
        <Button variant="outline" onClick={exportXlsx} disabled={!lines.length}><Download className="h-4 w-4 mr-1" />Excel</Button>
      </CardContent></Card>

      {missing.length > 0 && (
        <Card className="border-amber-500/40 bg-amber-500/5"><CardContent className="p-4 text-sm flex gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
          <span>{missing.length} livraison(s) sans zone ou sans taux sur la période : leur montant est à 0. Rattachez les stations à une zone ci-dessous et vérifiez les taux, puis cliquez sur « Recalculer ».</span>
        </CardContent></Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Card className="glass-card"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Livraisons</p><p className="text-xl font-bold">{lines.length}</p></CardContent></Card>
        <Card className="glass-card"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Volume BL éligible</p><p className="text-xl font-bold">{fmt(totL)} L</p></CardContent></Card>
        <Card className="glass-card"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Montant à réclamer</p><p className="text-xl font-bold text-primary">{fmt(totA)} FCFA</p></CardContent></Card>
      </div>

      <Card className="glass-card">
        <CardHeader className="pb-2"><CardTitle className="text-base">Livraisons issues des dépotages</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow>{head.map((h, i) => <TableHead key={h} className={i >= 7 ? "text-right" : ""}>{h}</TableHead>)}<TableHead>Statut</TableHead></TableRow></TableHeader>
            <TableBody>
              {lines.length === 0 && <TableRow><TableCell colSpan={11} className="text-center text-muted-foreground py-6">Aucun dépotage sur la période choisie.</TableCell></TableRow>}
              {lines.map((l) => <TableRow key={l.id}>{row(l).map((v, i) => <TableCell key={i} className={`${i >= 7 ? "text-right" : ""} ${i === 9 ? "font-semibold" : ""} text-xs`}>{v}</TableCell>)}
                <TableCell>{l.status === "received" ? <Badge className="bg-emerald-500/15 text-emerald-500 border-emerald-500/30">Reçu</Badge> : <Badge className="bg-amber-500/15 text-amber-500 border-amber-500/30">À recouvrer</Badge>}</TableCell></TableRow>)}
            </TableBody>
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
