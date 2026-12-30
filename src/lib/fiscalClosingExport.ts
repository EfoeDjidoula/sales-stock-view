/** Dossier de clôture annuelle (Excel) : checklist, stocks de fin d'année, index et jauges de reprise, instances reportées. */
import { styledBuffer } from "@/lib/excelStyle";
import ExcelJS from "exceljs";
import { documentLabel, documentLocale } from "@/lib/documentLanguage";
import { CLOSING_ITEMS, CLOSING_SECTIONS, isBlockingItem, itemCount, type ClosingChecklist, type ClosingSummary } from "@/lib/fiscalClosing";

type Row = Record<string, unknown>;
export interface ClosingDossier {
  report: { year: number; status: string; checklist: ClosingChecklist; summary: ClosingSummary; archived: boolean };
  data: { stocks: Row[]; meter_readings: Row[]; tank_readings: Row[]; pending_entries: Row[]; open_trips: Row[]; customer_orders: Row[] };
}

const L = documentLabel;
const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const day = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString(documentLocale()) : "");

function sheet(wb: ExcelJS.Workbook, name: string, headers: string[], rows: unknown[][]) {
  const ws = wb.addWorksheet(name);
  ws.addRow(headers.map((h) => L(h))).font = { bold: true };
  rows.forEach((r) => ws.addRow(r));
  ws.columns.forEach((c) => { c.width = 24; });
  ws.views = [{ state: "frozen", ySplit: 1 }];
  return ws;
}

export async function exportClosingDossier(d: ClosingDossier, ctx: { company: string; country: string; products: Record<string, string> }) {
  const wb = new ExcelJS.Workbook();
  const { summary, checklist, year, status } = d.report;
  const stations = summary.stations_without_entries ?? [];

  const ws = wb.addWorksheet(L("Checklist"));
  ws.addRow([`${ctx.company} — ${ctx.country}`]).font = { bold: true, size: 13 };
  ws.addRow([`${L("Clôture de l'exercice")} ${year} — ${L(status === "closed" ? "Clôturé" : "Ouvert")}`]).font = { bold: true };
  ws.addRow([`${L("Situation au")} ${day(summary.evaluated_at)}`]);
  ws.addRow([]);
  ws.addRow(["N°", L("Section"), L("Point à vérifier"), L("Anomalies"), L("Bloquant"), L("Confirmé")]).font = { bold: true };
  for (const item of CLOSING_ITEMS) {
    const section = CLOSING_SECTIONS.find((s) => s.id === item.section)!;
    ws.addRow([item.n, `${section.id}. ${L(section.label)}`, L(item.label), itemCount(summary, item.n), L(isBlockingItem(item) ? "Oui" : "Non"), L(checklist.checked?.[String(item.n)] ? "Oui" : "Non")]);
  }
  if (stations.length) {
    ws.addRow([]);
    ws.addRow([L("Stations sans saisie dans l'année"), "", L("Justification")]).font = { bold: true };
    stations.forEach((s) => ws.addRow([s.name, "", checklist.notes?.[`station_${s.id}`] ?? ""]));
  }
  ws.columns = [{ width: 8 }, { width: 44 }, { width: 60 }, { width: 14 }, { width: 12 }, { width: 12 }];

  const prod = (r: Row) => ctx.products[String(r.product_id)] ?? String(r.product_type ?? "");
  sheet(wb, L("Stocks fin d'année"), ["Lieu", "Cuve", "Produit", "Stock théorique de fin (L)"],
    d.data.stocks.map((r) => [r.station ?? L(r.location_type === "depot" ? "Dépôt" : "Station"), r.tank ?? "", prod(r), num(r.theoretical_end)]));
  sheet(wb, L("Index de reprise"), ["Station", "Pompe", "Produit", "Date du dernier index", "Index d'arrivée = index de départ suivant"],
    d.data.meter_readings.map((r) => [r.station, r.pump ?? "", L(String(r.product_type ?? "")), day(r.entry_date), num(r.next_start_reading)]));
  sheet(wb, L("Jauges de reprise"), ["Station", "Cuve", "Produit", "Date", "Jauge physique (L)", "Stock théorique (L)"],
    d.data.tank_readings.map((r) => [r.station, r.tank ?? "", L(String(r.product_type ?? "")), day(r.entry_date), num(r.physical_end), num(r.theoretical_end)]));
  sheet(wb, L("Saisies non validées"), ["Station", "Date", "Statut"],
    d.data.pending_entries.map((r) => [r.station, day(r.entry_date), r.status]));
  sheet(wb, L("Transports en cours"), ["Référence", "Statut", "Quantité chargée (L)", "Départ prévu"],
    d.data.open_trips.map((r) => [r.reference, r.status, num(r.qty_loaded), day(r.planned_departure)]));
  sheet(wb, L("BC clients reportés"), ["Référence", "Date", "Statut", "Portée"],
    d.data.customer_orders.map((r) => [r.reference, day(r.order_date), r.status, L(r.is_global ? "Global" : "Site")]));

  const a = document.createElement("a");
  const bySection = CLOSING_SECTIONS.map((s) => CLOSING_ITEMS.filter((i) => i.section === s.id).reduce((t, i) => t + (Number(itemCount(summary, i.n)) || 0), 0));
  const stockByProduct = new Map<string, number>();
  d.data.stocks.forEach((r) => stockByProduct.set(prod(r), (stockByProduct.get(prod(r)) ?? 0) + (num(r.theoretical_end) ?? 0)));
  const buffer = await styledBuffer(wb, {
    title: `${L("Clôture de l'exercice")} ${year}`, subtitle: `${ctx.company} — ${ctx.country}`, auto: false,
    kpis: [
      { label: L("Points bloquants à solder"), value: CLOSING_ITEMS.filter((i) => isBlockingItem(i) && Number(itemCount(summary, i.n)) > 0).length },
      { label: L("Anomalies relevées"), value: bySection.reduce((t, v) => t + v, 0) },
      { label: L("Points confirmés"), value: `${CLOSING_ITEMS.filter((i) => checklist.checked?.[String(i.n)]).length} / ${CLOSING_ITEMS.length}` },
      { label: L("Stations sans saisie dans l'année"), value: stations.length },
    ],
    charts: [
      { type: "bar", title: L("Anomalies par section"), labels: CLOSING_SECTIONS.map((s) => s.id), series: [{ name: L("Anomalies"), values: bySection }] },
      { type: "donut", title: L("Stocks de fin d'année par produit (L)"), labels: [...stockByProduct.keys()], values: [...stockByProduct.values()] },
    ],
  });
  a.href = URL.createObjectURL(new Blob([buffer]));
  a.download = `Cloture_${year}_${ctx.company.replace(/[^\p{L}\p{N}]+/gu, "_")}_${ctx.country.replace(/[^\p{L}\p{N}]+/gu, "_")}.xlsx`;
  a.click();
}
