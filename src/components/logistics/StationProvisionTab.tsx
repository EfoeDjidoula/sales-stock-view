import { styledBuffer } from "@/lib/excelStyle";
import { documentLocale, documentLabel, documentTemplate } from "@/lib/documentLanguage";
import { useMemo, useState } from "react";
import ExcelJS from "exceljs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Download, FileDown } from "lucide-react";
import { jsPDF } from "@/lib/pdf";
import { summarize, fuelOf, type ProvisionLine } from "@/lib/stationProvision";
import { useCountryPrices } from "@/hooks/useCountryPrices";
import { supabase } from "@/integrations/supabase/client";

const db = supabase as any; // eslint-disable-line @typescript-eslint/no-explicit-any

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const fmt = (n: number) => Math.round(n).toLocaleString(documentLocale());
const ALL = "__all";
const iso = (d: Date) => d.toISOString().slice(0, 10);

export const StationProvisionTab = ({ d, L }: { d: Record<string, Row[]>; L: (fr: string, en: string) => string }) => {
  const { priceOf } = useCountryPrices();
  const now = new Date();
  const [from, setFrom] = useState(iso(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(iso(now));
  const [station, setStation] = useState(ALL);

  const name = (list: string, id: string) => (d[list] ?? []).find((x) => x.id === id)?.name ?? "—";
  const lines: ProvisionLine[] = useMemo(() => (d.liftings ?? []).filter((b) => b.status === "signed").flatMap((b) => {
    const trip = (d.trips ?? []).find((t) => t.id === b.trip_id);
    const date = String(trip?.delivered_at ?? trip?.loaded_at ?? "").slice(0, 10);
    if (!trip || !trip.loaded_at || date < from || date > to) return [];
    return (d.loads ?? []).filter((l) => l.trip_id === b.trip_id && l.station_id && (station === ALL || l.station_id === station)).map((l) => {
      const fuel = fuelOf((d.products ?? []).find((x) => x.id === l.product_id));
      const unit = fuel ? priceOf(date, fuel) : 0;
      return { stationId: l.station_id, productId: l.product_id, date, litres: Number(l.qty_litres), unitPrice: unit, amount: unit * Number(l.qty_litres), tripRef: trip.reference, provisionNumber: l.provision_number ?? null };
    });
  }), [d, priceOf, from, to, station]);
  const sum = summarize(lines);
  const total = lines.reduce((s, l) => s + l.amount, 0);

  // Une mise à disposition = un transport livré à une station.
  const items = useMemo(() => {
    const m = new Map<string, { key: string; number: string; tripRef: string; stationId: string; date: string; lines: ProvisionLine[] }>();
    lines.forEach((l) => { const k = l.tripRef + "|" + l.stationId; const e = m.get(k) ?? { key: k, number: l.provisionNumber ?? "—", tripRef: l.tripRef, stationId: l.stationId, date: l.date, lines: [] }; e.lines.push(l); m.set(k, e); });
    return [...m.values()].sort((a, b) => b.date.localeCompare(a.date));
  }, [lines]);

  const printPdf = (it: (typeof items)[number]) => {
    const doc = new jsPDF({ unit: "mm", format: "a4" }); const W = doc.internal.pageSize.getWidth(); let y = 34;
    doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.text(documentLabel("AVIS DE MISE À DISPOSITION"), W / 2, y, { align: "center" }); y += 10;
    doc.setFontSize(9.5);
    ([[documentLabel("N° mise à disposition"), it.number], [documentLabel("Station"), name("stations", it.stationId)], [documentLabel("Transport"), it.tripRef], [documentLabel("Date de livraison"), it.date.split("-").reverse().join("/")], [documentLabel("Base de valorisation"), documentLabel("Volume BL chargé × prix pompe en vigueur à la date")]] as [string, string][])
      .forEach(([k, v]) => { doc.setFont("helvetica", "bold"); doc.text(`${k} :`, 14, y); doc.setFont("helvetica", "normal"); doc.text(v, 58, y); y += 6; });
    y += 4; const cols = [14, 80, 120, 160]; const head = [documentLabel("Produit"), "Litres (BL)", documentLabel("Prix pompe"), documentLabel("Valeur")];
    doc.setFillColor(230, 230, 230); doc.rect(12, y - 5, W - 24, 7, "F"); doc.setFont("helvetica", "bold");
    head.forEach((h, i) => doc.text(h, cols[i], y)); y += 7; doc.setFont("helvetica", "normal");
    summarize(it.lines).forEach((s) => {
      const unit = s.litres ? s.amount / s.litres : 0;
      [name("products", s.productId), fmt(s.litres), fmt(unit), fmt(s.amount)].forEach((v, k) => doc.text(v, cols[k], y));
      doc.line(12, y + 2, W - 12, y + 2); y += 7;
    });
    doc.setFont("helvetica", "bold");
    doc.text(documentLabel("Total"), cols[0], y); doc.text(fmt(it.lines.reduce((a, l) => a + l.litres, 0)), cols[1], y); doc.text(documentTemplate`${fmt(it.lines.reduce((a, l) => a + l.amount, 0))} FCFA`, cols[3], y); y += 20;
    doc.setFont("helvetica", "normal"); doc.text(documentLabel("Le Responsable Logistique"), 20, y); doc.text(documentLabel("Le Gérant de la station"), W - 70, y);
    doc.save(`mise-a-disposition_${it.number}_${name("stations", it.stationId)}.pdf`);
  };

  // Export au format du fichier de suivi : une ligne par mise à disposition, volumes par cuve de dépotage.
  const exportXlsx = async () => {
    const tripIds = [...new Set(items.map((it) => (d.trips ?? []).find((t) => t.reference === it.tripRef)?.id).filter(Boolean))];
    const stationIds = [...new Set(items.map((it) => it.stationId))];
    const [notes, dis, tanks, sts, vehs] = await Promise.all([
      db.from("logistics_delivery_notes").select("trip_id,station_id,number,superseded_at,created_at").in("trip_id", tripIds),
      db.from("logistics_discharges").select("trip_id,station_id,product_id,tank_id,qty_bl,discharge_date,created_at").in("trip_id", tripIds),
      db.from("tanks").select("id,name,station_id,product_id,product_type").in("station_id", stationIds),
      db.from("stations").select("id,name,location,perequation_locality").in("id", stationIds),
      db.from("logistics_vehicles").select("id,registration"),
    ]);
    const reg = (id?: string) => (vehs.data ?? []).find((v: Row) => v.id === id)?.registration;
    const dmy = (x?: string | null) => (x ? String(x).slice(0, 10).split("-").reverse().join("/") : "");
    const ws = new ExcelJS.Workbook(); const sh = ws.addWorksheet(documentLabel("Mise à disposition"));
    const head = [documentLabel("DATE BL"), documentLabel("DATE DEPOTAGE"), documentLabel("N°BE"), documentLabel("NUM BL"), documentLabel("Num CC"), documentLabel("SITES LIVRES"), documentLabel("VILLE"), documentLabel("ZONE"), documentLabel("SUPER 1"), documentLabel("SUPER 2"), documentLabel("GASOIL 1"), documentLabel("GASOIL 2"), documentLabel("Ref MAD")];
    const hr = sh.addRow(head);
    hr.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF3A3A2A" } }; c.alignment = { horizontal: "center", vertical: "middle", wrapText: true }; });
    const border = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } } as const;
    const tot = [0, 0, 0, 0];
    const bySite = new Map<string, number>();
    [...items].sort((a, b) => a.date.localeCompare(b.date)).forEach((it) => {
      const trip = (d.trips ?? []).find((t) => t.reference === it.tripRef); const be = (d.liftings ?? []).find((b) => b.trip_id === trip?.id);
      const st = (sts.data ?? []).find((x: Row) => x.id === it.stationId) ?? {};
      const bl = (notes.data ?? []).filter((n: Row) => n.trip_id === trip?.id && n.station_id === it.stationId).sort((a: Row, b: Row) => (a.superseded_at ? 1 : 0) - (b.superseded_at ? 1 : 0))[0];
      const myDis = (dis.data ?? []).filter((x: Row) => x.trip_id === trip?.id && x.station_id === it.stationId);
      const vols = [0, 0, 0, 0];
      // Cuve n° = rang de la cuve parmi celles du même produit dans la station (cuve unique = 1).
      const slot = (productId: string, tankId?: string) => {
        const fuel = fuelOf((d.products ?? []).find((x) => x.id === productId)); if (!fuel) return -1;
        const same = (tanks.data ?? []).filter((t: Row) => t.station_id === it.stationId && (t.product_id === productId || String(t.product_type).toLowerCase() === fuel)).sort((a: Row, b: Row) => String(a.name).localeCompare(String(b.name), "fr", { numeric: true }));
        const rank = Math.max(0, same.findIndex((t: Row) => t.id === tankId));
        return (fuel === "super" ? 0 : 2) + Math.min(rank, 1);
      };
      if (myDis.length) myDis.forEach((x: Row) => { const k = slot(x.product_id, x.tank_id); if (k >= 0) vols[k] += Number(x.qty_bl); });
      else it.lines.forEach((l) => { const k = slot(l.productId); if (k >= 0) vols[k] += l.litres; });
      vols.forEach((v, i) => (tot[i] += v));
      const site = st.name ?? name("stations", it.stationId);
      bySite.set(site, (bySite.get(site) ?? 0) + vols.reduce((s, v) => s + v, 0));
      const depDate = myDis.map((x: Row) => x.discharge_date ?? x.created_at).filter(Boolean).sort()[0];
      sh.addRow([dmy(trip?.loaded_at ?? it.date), dmy(depDate), be?.number ?? "", bl?.number ?? "", [reg(be?.vehicle_id ?? trip?.vehicle_id), reg(be?.tanker_id ?? trip?.tanker_id)].filter(Boolean).join("/"),
        st.name ?? name("stations", it.stationId), st.location ?? "", st.perequation_locality ?? "", ...vols.map((v) => v || null), it.number]);
    });
    const tr = sh.addRow(["", "", "", "", "", documentLabel("TOTAL"), "", "", ...tot, ""]); tr.font = { bold: true };
    sh.eachRow((r) => r.eachCell({ includeEmpty: true }, (c, col) => { c.border = border; if (col >= 9 && col <= 12) c.numFmt = "# ##0"; }));
    [12, 14, 12, 12, 20, 28, 14, 16, 11, 11, 11, 11, 16].forEach((w, i) => (sh.getColumn(i + 1).width = w));
    sh.views = [{ state: "frozen", ySplit: 1 }];
    const sites = [...bySite].sort((x, y) => y[1] - x[1]).slice(0, 15);
    const buffer = await styledBuffer(ws, {
      title: documentLabel("Mise à disposition"), subtitle: `${dmy(from)} → ${dmy(to)}`, auto: false,
      kpis: [{ label: "Super (L)", value: tot[0] + tot[1] }, { label: `${documentLabel("Gasoil")} (L)`, value: tot[2] + tot[3] },
        { label: "Total (L)", value: tot.reduce((s, v) => s + v, 0) }, { label: documentLabel("SITES LIVRES"), value: bySite.size }],
      charts: [
        { type: "hbar", title: documentLabel("Volume livré par site (L)"), labels: sites.map(([k]) => k), values: sites.map(([, v]) => v) },
        { type: "donut", title: documentLabel("Volume livré par produit (L)"), labels: ["Super", documentLabel("Gasoil")], values: [tot[0] + tot[1], tot[2] + tot[3]] },
      ],
    });
    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `mise-a-disposition_${from}_${to}.xlsx`; a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-4">
      <Card className="glass-card"><CardContent className="p-4 grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
        <div className="space-y-1"><Label className="text-xs">{L("Du", "From")}</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="space-y-1"><Label className="text-xs">{L("Au", "To")}</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <div className="space-y-1"><Label className="text-xs">{L("Station", "Station")}</Label>
          <Select value={station} onValueChange={setStation}><SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value={ALL}>{L("Toutes", "All")}</SelectItem>{(d.stations ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></div>
        <Button variant="outline" onClick={exportXlsx} disabled={!lines.length}><Download className="h-4 w-4 mr-1" />Excel</Button>
      </CardContent></Card>
      <Card className="glass-card">
        <CardHeader className="pb-2"><CardTitle className="text-base">{L("Détail des mises à disposition", "Provision details")}</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>{L("N°", "No.")}</TableHead><TableHead>Date</TableHead><TableHead>{L("Transport", "Trip")}</TableHead><TableHead>{L("Station", "Station")}</TableHead><TableHead className="text-right">{L("Litres (BL)", "Litres")}</TableHead><TableHead className="text-right">{L("Valeur", "Value")}</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {items.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-6">{L("Aucune livraison signée sur la période choisie : élargissez les dates « Du / Au » pour voir les boutons PDF.", "No signed delivery in this period: widen the dates to see PDF buttons.")}</TableCell></TableRow>}
              {items.map((it) => <TableRow key={it.key}><TableCell className="font-mono text-xs">{it.number}</TableCell><TableCell>{it.date.split("-").reverse().join("/")}</TableCell><TableCell className="text-xs">{it.tripRef}</TableCell><TableCell>{name("stations", it.stationId)}</TableCell>
                <TableCell className="text-right">{fmt(it.lines.reduce((a, l) => a + l.litres, 0))}</TableCell><TableCell className="text-right">{fmt(it.lines.reduce((a, l) => a + l.amount, 0))}</TableCell>
                <TableCell><Button size="sm" variant="outline" title="PDF" onClick={() => printPdf(it)}><FileDown className="h-4 w-4 mr-1" />PDF</Button></TableCell></TableRow>)}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <Card className="glass-card">
        <CardHeader className="pb-2"><CardTitle className="text-base">{L("Mise à disposition & valorisation par station", "Station provision & valuation")}</CardTitle>
          <p className="text-xs text-muted-foreground">{L("Volume BL chargé × prix pompe du pays en vigueur à la date de livraison (structure de prix). Lecture seule, aucun stock modifié.", "Loaded DN volume × country pump price in force on delivery date. Read-only.")}</p></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>{L("Station", "Station")}</TableHead><TableHead>{L("Produit", "Product")}</TableHead><TableHead className="text-right">{L("Livraisons", "Deliveries")}</TableHead><TableHead className="text-right">{L("Litres (BL)", "Litres (DN)")}</TableHead><TableHead className="text-right">{L("Valeur au prix pompe", "Value at pump price")}</TableHead></TableRow></TableHeader>
            <TableBody>
              {sum.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">{L("Aucune mise à disposition sur la période.", "No provision in this period.")}</TableCell></TableRow>}
              {sum.map((s) => <TableRow key={s.stationId + s.productId}><TableCell>{name("stations", s.stationId)}</TableCell><TableCell>{name("products", s.productId)}</TableCell><TableCell className="text-right">{s.count}</TableCell><TableCell className="text-right">{fmt(s.litres)}</TableCell><TableCell className="text-right">{fmt(s.amount)}</TableCell></TableRow>)}
              {sum.length > 0 && <TableRow className="font-semibold"><TableCell colSpan={3}>Total</TableCell><TableCell className="text-right">{fmt(sum.reduce((a, s) => a + s.litres, 0))}</TableCell><TableCell className="text-right">{fmt(total)}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};
