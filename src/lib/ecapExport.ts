import { styledBuffer, type StyleOptions } from "@/lib/excelStyle";
import { documentLocale, documentLabel, documentLabels, documentTemplate } from "@/lib/documentLanguage";
/** Exports des récaps ECAP et des fiches d'inventaire (Excel calqué sur les modèles + PDF sur papier à en-tête). */
import ExcelJS from "exceljs";
import type { GsDay } from "@/lib/globalStockSheet";
import { jsPDF } from "@/lib/pdf";
import { dateFr, section, signatures, table, type Col, type Doc } from "@/lib/accountClosingExport";
import { interleaveFuels, type InventoryCash, type InventoryTankLine, type PumpRecap, type SalesLine, type VoucherRecap } from "@/lib/ecap";

export interface EcapSheet {
  kind: "hebdo" | "mensuel";
  stationName: string; gerant: string; from: string; to: string; includePending: boolean;
  pumps: PumpRecap; rows: SalesLine[]; total: SalesLine; vouchers: VoucherRecap; missing: string[];
}
export interface InventorySheet {
  stationName: string; from: string; to: string; heureDe: string; heureA: string; gerant: string;
  controleurs: string[]; observation: string; includePending: boolean;
  pumps: PumpRecap; tanks: InventoryTankLine[]; cash: InventoryCash; venteSaisie: number; missing: string[];
}

const n0 = (v: number) => (Number(v) || 0).toLocaleString(documentLocale(), { maximumFractionDigits: 0 });
const n2 = (v: number) => (Number(v) || 0).toLocaleString(documentLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const safe = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, "_");
const fuelName = (f: string) => (f === "super" ? documentLabel("SUPER") : f === "gasoil" ? documentLabel("GASOIL") : documentLabel("AUTRE"));
const pending = (b: boolean) => (b ? documentLabel("Saisies validées N+1 + en attente") : documentLabel("Saisies validées N+1 uniquement"));

export const ECAP_TITLES = { hebdo: "RÉCAPITULATIF HEBDOMADAIRE DES VENTES DES STATIONS", mensuel: "RÉCAPITULATIF MENSUEL DES VENTES DES STATIONS" } as const;
export const SALES_HEADERS = ["Vente", "Bons société", "Bons clients", "Tickets valeur", "Cartes", "MoMo Pay", "À verser", "Vers. banque", "Écart"];
export const salesCells = (l: SalesLine) => [l.vente, l.bonsSociete, l.bonsClients, l.tickets, l.cartes, l.momo, l.aVerser, l.versementBanque, l.ecart];
export const ECAP_SIGNATURES = ["VISA ET NOM DU GÉRANT", "LE VÉRIFICATEUR", "LE DIRECTEUR EXPLOITATION"];
export const INVENTORY_SIGNATURES = ["VISA ET NOM DU GÉRANT", "CONTRÔLEUR 1", "CONTRÔLEUR 2", "CONTRÔLEUR 3", "LE DIRECTEUR EXPLOITATION"];
export const TANK_INV_HEADERS = ["Départ", "Dépotage (BL)", "Sorties index", "Théorique", "Jauge du jour", "Sortie sur cuve", "Écart sur stock"];
export const tankInvCells = (t: InventoryTankLine) => [t.depart, t.depotage, t.sortieIndex, t.theorique, t.jauge, t.sortieCuve, t.ecart];
export const CASH_HEADERS = ["Montant", "Bons société", "Bons clients", "Cartes", "Tickets valeur", "MoMo Pay", "Liquidité vendue", "Espèces comptées", "Écart"];
export const cashCells = (c: InventoryCash) => [c.montant, c.bonsSociete, c.bonsClients, c.cartes, c.tickets, c.momo, c.liquidite, c.especes, c.ecart];

/** Lignes pistolets + sous-totaux par carburant (cumul, PU, montant). */
function pumpRows(p: PumpRecap) {
  const out: { cells: (string | number)[]; bold?: boolean }[] = [];
  (["super", "gasoil"] as const).forEach((f) => {
    const ls = p.lines.filter((l) => l.fuel === f);
    if (!ls.length) return;
    ls.forEach((l) => out.push({ cells: [l.name, l.indexArrivee, l.indexDepart, l.sortie, l.retour, l.net, "", l.montant] }));
    const r = p.fuels[f];
    out.push({ cells: [documentTemplate`CUMUL ${fuelName(f)}`, "", "", "", "", r.cumul, r.puVariable ? documentTemplate`${n0(r.pu)} (moy.)` : r.pu, r.montant], bold: true });
  });
  out.push({ cells: [documentLabel("TOTAL"), "", "", "", "", "", "", p.totalMontant], bold: true });
  return out;
}
const PUMP_HEADERS = ["Pompes", "Index arrivée", "Index départ", "Sortie", "Ret. cuve", "Sortie réelle", "PU", "Montant"];
const fmtPump = (c: (string | number)[]) => c.map((v, i) => (typeof v === "string" ? v : i === 6 || i === 7 ? n0(v) : n2(v)));

export function ecapHeader(s: EcapSheet): string[] {
  return [documentLabel(ECAP_TITLES[s.kind]), documentTemplate`SITE : ${s.stationName.toUpperCase()}`, documentTemplate`PÉRIODE DU ${dateFr(s.from)} AU ${dateFr(s.to)}   ·   ${pending(s.includePending)}`, documentTemplate`Gérant : ${s.gerant || "…………………………"}`];
}
export function inventoryHeader(s: InventorySheet): string[] {
  const date = s.from === s.to ? documentTemplate`DATE DE RELEVÉ DES DONNÉES : ${dateFr(s.to)}` : documentTemplate`RELEVÉ DES DONNÉES DU ${dateFr(s.from)} AU ${dateFr(s.to)}`;
  return [
    documentLabel("FICHE DES DONNÉES D'INVENTAIRE PÉRIODIQUE DES STATIONS"), documentTemplate`SITE : ${s.stationName.toUpperCase()}`,
    documentTemplate`${date}   ·   HEURE DE RELEVÉ : DE ${s.heureDe || "…H…"} À ${s.heureA || "…H…"}`,
    documentTemplate`Gérant : ${s.gerant || "…………………………"}   ·   ${pending(s.includePending)}`,
  ];
}

/* ---------------- Excel ---------------- */

const THIN = { style: "thin" as const, color: { argb: "FF9CA3AF" } };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };

function title(ws: ExcelJS.Worksheet, lines: string[], cols: number) {
  lines.forEach((l, i) => {
    const r = ws.addRow([l]);
    ws.mergeCells(r.number, 1, r.number, cols);
    r.getCell(1).alignment = { horizontal: "center" };
    r.font = { bold: i < 2, size: i === 0 ? 12 : 10 };
  });
  ws.addRow([]);
}
function grid(ws: ExcelJS.Worksheet, header: string[], rows: { cells: (string | number)[]; bold?: boolean }[], heading?: string) {
  if (heading) { const h = ws.addRow([heading]); h.font = { bold: true }; ws.mergeCells(h.number, 1, h.number, header.length); }
  const hr = ws.addRow(header);
  hr.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F2937" } }; c.border = BORDER; c.alignment = { horizontal: "center", vertical: "middle", wrapText: true }; });
  rows.forEach((r) => {
    const row = ws.addRow(r.cells);
    for (let i = 1; i <= header.length; i++) {
      const c = row.getCell(i);
      c.border = BORDER;
      if (typeof c.value === "number") c.numFmt = "#,##0.00";
      if (r.bold) { c.font = { bold: true }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFED7AA" } }; }
    }
  });
  ws.addRow([]);
}
function signRow(ws: ExcelJS.Worksheet, labels: string[]) {
  ws.addRow([]);
  const r = ws.addRow(labels.flatMap((l) => [l, ""]));
  r.font = { bold: true };
}
async function download(wb: ExcelJS.Workbook, name: string, style: StyleOptions = {}) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([await styledBuffer(wb, style)]));
  a.download = name;
  a.click();
}
const sheetName = (wb: ExcelJS.Workbook, base: string) => {
  let n = base.replace(/[\\/?*[\]:]/g, " ").slice(0, 28) || documentLabel("Station"), i = 2;
  while (wb.getWorksheet(n)) n = `${n.slice(0, 25)} ${i++}`;
  return n;
};

function ecapWorksheet(wb: ExcelJS.Workbook, s: EcapSheet, company: string) {
  const ws = wb.addWorksheet(sheetName(wb, `${s.stationName} ${s.kind === "hebdo" ? documentLabel("HEBDO") : documentLabel("MENSUEL")}`));
  title(ws, [company, ...ecapHeader(s)], 10);
  grid(ws, documentLabels(PUMP_HEADERS), pumpRows(s.pumps));
  const first = s.kind === "hebdo" ? "Dates" : documentLabel("Périodes");
  grid(ws, [first, ...documentLabels(SALES_HEADERS)], [...s.rows.map((l) => ({ cells: [l.label, ...salesCells(l)] })), { cells: [documentLabel("TOTAL"), ...salesCells(s.total)], bold: true }],
    s.kind === "hebdo" ? documentLabel("DÉTAIL DES VENTES JOURNALIÈRES") : documentLabel("DÉTAIL DES VENTES HEBDOMADAIRES DE LA STATION"));
  if (s.kind === "hebdo") {
    grid(ws, [documentLabel("Libellés"), documentLabel("Montants")], [
      ...s.vouchers.lines.map((l) => ({ cells: [documentLabel(l.label), l.montant] })),
      { cells: [documentLabel("TOTAL DES BONS + TICKETS VALEUR + CARTES + MOMO PAY"), s.vouchers.totalDeductions], bold: true },
      { cells: [documentLabel("VERSEMENT BANQUE"), s.vouchers.versementBanque] },
      { cells: [documentLabel("TOTAL"), s.vouchers.total], bold: true },
      { cells: [documentLabel("VENTE DE LA PÉRIODE"), s.vouchers.vente] },
      { cells: [documentLabel("ÉCART (TOTAL − VENTE)"), s.vouchers.ecart], bold: true },
    ], documentLabel("RÉCAPITULATIF DES BONS, TICKETS VALEUR, CARTES ET MOMO PAY"));
  }
  signRow(ws, documentLabels(ECAP_SIGNATURES));
  ws.columns.forEach((c, i) => { c.width = i === 0 ? 34 : 15; });
}

export async function exportEcapXlsx(sheets: EcapSheet[], company: string) {
  if (!sheets.length) return;
  const wb = new ExcelJS.Workbook();
  sheets.forEach((s) => ecapWorksheet(wb, s, company));
  const s = sheets[0];
  const who = sheets.length > 1 ? "toutes_stations" : safe(s.stationName);
  const sum = (k: keyof SalesLine) => sheets.reduce((t, x) => t + (Number(x.total[k]) || 0), 0);
  await download(wb, `ECAP_${s.kind}_${who}_${s.from}_au_${s.to}.xlsx`, {
    title: documentLabel(ECAP_TITLES[s.kind]), subtitle: documentTemplate`PÉRIODE DU ${dateFr(s.from)} AU ${dateFr(s.to)}`, auto: false,
    kpis: [{ label: documentLabel("Vente"), value: sum("vente") }, { label: documentLabel("À verser"), value: sum("aVerser") },
      { label: documentLabel("Vers. banque"), value: sum("versementBanque") }, { label: documentLabel("Écart"), value: sum("ecart") }],
    charts: [
      sheets.length > 1
        ? { type: "hbar", title: documentLabel("Ventes par station"), labels: sheets.map((x) => x.stationName), values: sheets.map((x) => x.total.vente) }
        : { type: "bar", title: documentLabel("Ventes et versements par période"), labels: s.rows.map((l) => l.label),
            series: [{ name: documentLabel("Vente"), values: s.rows.map((l) => l.vente) }, { name: documentLabel("Vers. banque"), values: s.rows.map((l) => l.versementBanque) }] },
      { type: "donut", title: documentLabel("Répartition des encaissements"),
        labels: documentLabels(["Vers. banque", "Bons société", "Bons clients", "Tickets valeur", "Cartes", "MoMo Pay"]),
        values: [sum("versementBanque"), sum("bonsSociete"), sum("bonsClients"), sum("tickets"), sum("cartes"), sum("momo")] },
      ...(sheets.length > 1 ? [] : [{ type: "line" as const, title: documentLabel("Écart de versement par période"), labels: s.rows.map((l) => l.label), series: [{ name: documentLabel("Écart"), values: s.rows.map((l) => l.ecart) }] }]),
    ],
  });
}

export async function exportInventoryXlsx(s: InventorySheet, company: string) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName(wb, s.stationName));
  title(ws, [company, ...inventoryHeader(s)], 13);
  grid(ws, documentLabels(PUMP_HEADERS).slice(0, 6), pumpRows(s.pumps).filter((r) => r.cells[0] !== "TOTAL").map((r) => ({ ...r, cells: r.cells.slice(0, 6) })), documentLabel("PARTIE 1 — RELEVÉ DES DONNÉES SUR POMPES"));
  grid(ws, [documentLabel("Cuves"), ...documentLabels(TANK_INV_HEADERS)], s.tanks.map((t) => ({ cells: [t.name, ...tankInvCells(t)] })), documentLabel("PARTIE 2 — RELEVÉ DES DONNÉES SUR CUVES"));
  grid(ws, [documentLabel("Pompes"), documentLabel("Sorties réelles"), documentLabel("PU"), documentLabel("Montant")], [
    ...interleaveFuels(s.pumps.lines).map((l) => ({ cells: [l.name, l.net, l.net ? Math.round(l.montant / l.net) : 0, l.montant] })),
    { cells: [documentLabel("CUMUL MONTANT"), "", "", s.pumps.totalMontant], bold: true },
  ], documentLabel("PARTIE 3 — VENTES, BONS ET MONÉTIQUE"));
  grid(ws, documentLabels(CASH_HEADERS), [{ cells: cashCells(s.cash), bold: true }]);
  signRow(ws, documentLabels(INVENTORY_SIGNATURES));
  ws.addRow([]);
  ws.addRow([documentLabel("OBSERVATION"), s.observation]).font = { bold: true };
  ws.columns.forEach((c, i) => { c.width = i === 0 ? 30 : 15; });
  await download(wb, `Fiche_inventaire_${safe(s.stationName)}_${s.from}_au_${s.to}.xlsx`, {
    title: documentLabel("FICHE DES DONNÉES D'INVENTAIRE PÉRIODIQUE DES STATIONS"), subtitle: s.stationName, auto: false,
    kpis: [{ label: documentLabel("Montant"), value: s.cash.montant }, { label: documentLabel("Liquidité vendue"), value: s.cash.liquidite },
      { label: documentLabel("Espèces comptées"), value: s.cash.especes }, { label: documentLabel("Écart"), value: s.cash.ecart }],
    charts: [
      { type: "bar", title: documentLabel("Stock théorique et jauge par cuve (L)"), labels: s.tanks.map((t) => t.name),
        series: [{ name: documentLabel("Théorique"), values: s.tanks.map((t) => t.theorique) }, { name: documentLabel("Jauge du jour"), values: s.tanks.map((t) => t.jauge) }] },
      { type: "hbar", title: documentLabel("Écart sur stock par cuve (L)"), labels: s.tanks.map((t) => t.name), values: s.tanks.map((t) => t.ecart) },
      { type: "hbar", title: documentLabel("Sorties réelles par pompe (L)"), labels: s.pumps.lines.map((l) => l.name), values: s.pumps.lines.map((l) => l.net) },
    ],
  });
}

/* ---------------- PDF ---------------- */

function headerBlock(doc: Doc, lines: string[], warn?: string): number {
  let y = 10;
  doc.setTextColor(31, 41, 55);
  lines.forEach((l, i) => { doc.setFont("helvetica", i < 2 ? "bold" : "normal"); doc.setFontSize(i === 0 ? 11 : 8.5); doc.text(l, 10, y + 4); y += i === 0 ? 6 : 4.5; });
  if (warn) { doc.setTextColor(180, 83, 9); doc.setFontSize(8); doc.text(warn, 10, y + 4); y += 5; doc.setTextColor(31, 41, 55); }
  return y + 2;
}
const missingNote = (m: string[]) => (m.length ? documentTemplate`${m.length} jour(s) sans saisie retenue sur la période.` : undefined);

function drawEcap(doc: Doc, s: EcapSheet) {
  let y = headerBlock(doc, ecapHeader(s), missingNote(s.missing));
  const pc: Col[] = [{ label: documentLabel("Pompes"), w: 30 }, ...[22, 22, 20, 18, 22].map((w, i) => ({ label: documentLabel(PUMP_HEADERS[i + 1]), w, right: true })), { label: documentLabel("PU"), w: 22, right: true }, { label: documentLabel("Montant"), w: 34, right: true }];
  y = table(doc, y, pc, pumpRows(s.pumps).map((r) => ({ cells: fmtPump(r.cells), bold: r.bold })));
  y = section(doc, y, s.kind === "hebdo" ? documentLabel("DÉTAIL DES VENTES JOURNALIÈRES (FCFA)") : documentLabel("DÉTAIL DES VENTES HEBDOMADAIRES DE LA STATION (FCFA)"));
  const sc: Col[] = [{ label: s.kind === "hebdo" ? "Dates" : documentLabel("Périodes"), w: 22 }, ...documentLabels(SALES_HEADERS).map((label) => ({ label, w: 18.66, right: true }))];
  y = table(doc, y, sc, [
    ...s.rows.map((l) => ({ cells: [l.label, ...(l.jours ? salesCells(l).map(n0) : documentLabels(SALES_HEADERS).map(() => "—"))] })),
    { cells: [documentLabel("TOTAL"), ...salesCells(s.total).map(n0)], bold: true },
  ]);
  if (s.kind === "hebdo") {
    y = section(doc, y, documentLabel("RÉCAPITULATIF DES BONS, TICKETS VALEUR, CARTES ET MOMO PAY (FCFA)"), 44);
    y = table(doc, y, [{ label: documentLabel("Libellés"), w: 110 }, { label: documentLabel("Montants"), w: 40, right: true }], [
      ...s.vouchers.lines.map((l) => ({ cells: [documentLabel(l.label), n0(l.montant)] })),
      { cells: [documentLabel("TOTAL BONS + TICKETS VALEUR + CARTES + MOMO PAY"), n0(s.vouchers.totalDeductions)], bold: true },
      { cells: [documentLabel("VERSEMENT BANQUE"), n0(s.vouchers.versementBanque)] },
      { cells: [documentLabel("TOTAL"), n0(s.vouchers.total)], bold: true },
      { cells: [documentLabel("VENTE DE LA PÉRIODE"), n0(s.vouchers.vente)] },
      { cells: [documentLabel("ÉCART (TOTAL − VENTE)"), n0(s.vouchers.ecart)], bold: true },
    ]);
  }
  signatures(doc, y + 2, documentLabels(ECAP_SIGNATURES));
}

export function exportEcapPdf(sheets: EcapSheet[]) {
  if (!sheets.length) return;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  sheets.forEach((s, i) => { if (i) doc.addPage(); drawEcap(doc, s); });
  const s = sheets[0];
  doc.save(`ECAP_${s.kind}_${sheets.length > 1 ? "toutes_stations" : safe(s.stationName)}_${s.from}_au_${s.to}.pdf`);
}

export function exportInventoryPdf(s: InventorySheet) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  let y = headerBlock(doc, inventoryHeader(s), missingNote(s.missing));
  y = section(doc, y, documentLabel("PARTIE 1 — RELEVÉ DES DONNÉES SUR POMPES"));
  y = table(doc, y, [{ label: documentLabel("Pompes"), w: 40 }, ...documentLabels(PUMP_HEADERS).slice(1, 6).map((label) => ({ label, w: 32, right: true }))],
    pumpRows(s.pumps).filter((r) => r.cells[0] !== "TOTAL").map((r) => ({ cells: fmtPump(r.cells.slice(0, 6)), bold: r.bold })));
  y = section(doc, y, documentLabel("PARTIE 2 — RELEVÉ DES DONNÉES SUR CUVES (litres)"));
  y = table(doc, y, [{ label: documentLabel("Cuves"), w: 48 }, ...documentLabels(TANK_INV_HEADERS).map((label) => ({ label, w: 32, right: true }))],
    s.tanks.map((t) => ({ cells: [t.name, ...tankInvCells(t).map(n2)] })));
  y = section(doc, y, documentLabel("PARTIE 3 — VENTES, BONS ET MONÉTIQUE (FCFA)"), 40);
  y = table(doc, y, [{ label: documentLabel("Pompes"), w: 40 }, { label: documentLabel("Sorties réelles"), w: 32, right: true }, { label: documentLabel("PU"), w: 22, right: true }, { label: documentLabel("Montant"), w: 36, right: true }], [
    ...interleaveFuels(s.pumps.lines).map((l) => ({ cells: [l.name, n2(l.net), n0(l.net ? l.montant / l.net : 0), n0(l.montant)] })),
    { cells: [documentLabel("CUMUL MONTANT"), "", "", n0(s.pumps.totalMontant)], bold: true },
  ]);
  y = section(doc, y, documentLabel("CAISSE — LIQUIDITÉ VENDUE ET ESPÈCES COMPTÉES (FCFA)"), 62);
  y = table(doc, y, documentLabels(CASH_HEADERS).map((label) => ({ label, w: 30, right: true })), [{ cells: cashCells(s.cash).map(n0), bold: true }]);
  if (s.controleurs.some(Boolean)) { doc.setFontSize(8); doc.setFont("helvetica", "normal"); doc.text(documentTemplate`Contrôleurs : ${s.controleurs.filter(Boolean).join(" · ")}`, 10, y + 3); y += 6; }
  signatures(doc, y, documentLabels(INVENTORY_SIGNATURES));
  y += 26;
  if (y + 14 > doc.internal.pageSize.getHeight() - 8) { doc.addPage(); y = 12; }
  doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.text(documentLabel("OBSERVATION :"), 10, y + 4);
  doc.setFont("helvetica", "normal");
  doc.text(doc.splitTextToSize(s.observation || "", 240), 36, y + 4);
  doc.save(`Fiche_inventaire_${safe(s.stationName)}_${s.from}_au_${s.to}.pdf`);
}

/* ---------------- Bilan des ventes réseau ---------------- */
import { NETWORK_HEADERS, networkCells, type NetworkRow } from "@/lib/networkSales";

const networkTitle = (from: string, to: string, inc: boolean) => [
  from === to ? documentTemplate`BILAN DES VENTES ET ENCAISSEMENTS DU ${dateFr(from)}` : documentTemplate`BILAN DES VENTES ET ENCAISSEMENTS DU ${dateFr(from)} AU ${dateFr(to)}`,
  documentTemplate`RÉSEAU DES STATIONS   ·   ${pending(inc)}`,
];

export async function exportNetworkXlsx(rows: NetworkRow[], total: NetworkRow, from: string, to: string, inc: boolean, company: string) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(documentLabel("Bilan réseau"));
  title(ws, [company, ...networkTitle(from, to, inc)], NETWORK_HEADERS.length);
  grid(ws, documentLabels(NETWORK_HEADERS), [...rows.map((x) => ({ cells: networkCells(x) })), { cells: networkCells({ ...total, station: documentLabel(total.station) }), bold: true }]);
  ws.columns.forEach((c, i) => { c.width = i === 0 ? 24 : i === 11 ? 20 : 15; });
  const top = [...rows].sort((a, b) => b.vente - a.vente).slice(0, 15);
  await download(wb, `Bilan_ventes_reseau_${from}_au_${to}.xlsx`, {
    title: networkTitle(from, to, inc)[0], auto: false,
    kpis: [{ label: documentLabel("Vente totale"), value: total.vente }, { label: documentLabel("Vente réelle"), value: total.venteReelle },
      { label: documentLabel("Montant versé"), value: total.verse }, { label: documentLabel("Écart"), value: total.ecart }],
    charts: [
      { type: "hbar", title: documentLabel("Ventes par station"), labels: top.map((x) => x.station), values: top.map((x) => x.vente) },
      { type: "donut", title: documentLabel("Répartition des encaissements"),
        labels: documentLabels(["Liquidité", "Bons société", "Bons clients & partenaires", "Tickets valeur", "Cartes prépayées", "MoMo Pay"]),
        values: [total.liquidite, total.bonsSociete, total.bonsClients, total.tickets, total.cartes, total.momo] },
      { type: "hbar", title: documentLabel("Écart de versement par station"), labels: [...rows].sort((a, b) => Math.abs(b.ecart) - Math.abs(a.ecart)).slice(0, 15).map((x) => x.station),
        values: [...rows].sort((a, b) => Math.abs(b.ecart) - Math.abs(a.ecart)).slice(0, 15).map((x) => x.ecart) },
    ],
  });
}

export function exportNetworkPdf(rows: NetworkRow[], total: NetworkRow, from: string, to: string, inc: boolean) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const y = headerBlock(doc, networkTitle(from, to, inc));
  const cols: Col[] = documentLabels(NETWORK_HEADERS).map((label, i) => ({ label, w: i === 0 ? 30 : i === 11 ? 27 : 22, right: i > 0 && i < 11 }));
  const fmt = (x: NetworkRow) => networkCells(x).map((v) => (typeof v === "number" ? n0(v) : v));
  const end = table(doc, y, cols, [...rows.map((x) => ({ cells: fmt(x) })), { cells: fmt({ ...total, station: documentLabel(total.station) }), bold: true }]);
  signatures(doc, end + 2, [documentLabel("LE CONTRÔLEUR"), documentLabel("LE DIRECTEUR EXPLOITATION")]);
  doc.save(`Bilan_ventes_reseau_${from}_au_${to}.pdf`);
}

/* ---------- Fiche globale par produit (dépôt & répartition stations) ---------- */
export const GLOBAL_HEADERS = ["Date", "Mouvement", "Référence", "Détail", "Entrées (L)", "Sorties (L)", "Stock (L)"];
export function globalSheetRows(days: GsDay[]) {
  const out: { cells: (string | number)[]; bold?: boolean }[] = [];
  for (const d of days) {
    out.push({ cells: [dateFr(d.date), documentLabel("Stock début de journée"), "", "", "", "", d.opening], bold: true });
    d.purchases.forEach((p) => out.push({ cells: ["", documentLabel("Achat (BC)"), p.number, [p.proforma && documentTemplate`Pro-forma ${p.proforma}`, p.depot].filter(Boolean).join(" · "), p.qty, "", ""] }));
    d.liftings.forEach((l) => {
      out.push({ cells: ["", documentLabel("Enlèvement (BE)"), l.number, [l.truck, l.driver].filter(Boolean).join(" · "), "", l.qty, ""] });
      l.stations.forEach((s) => out.push({ cells: ["", "  → Destination", "", s.name, "", s.qty, ""] }));
    });
    out.push({ cells: ["", documentLabel("Stock fin de journée"), "", "", d.inQty, d.outQty, d.closing], bold: true });
  }
  return out;
}
const globalTitle = (product: string, from: string, to: string) => [documentTemplate`FICHE GLOBALE DE MOUVEMENT & DISTRIBUTION — ${product.toUpperCase()}`, documentTemplate`PÉRIODE DU ${dateFr(from)} AU ${dateFr(to)}`];
export async function exportGlobalXlsx(days: GsDay[], product: string, from: string, to: string, company: string) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(documentLabel("Fiche globale"));
  title(ws, [company, ...globalTitle(product, from, to)], documentLabels(GLOBAL_HEADERS).length);
  grid(ws, documentLabels(GLOBAL_HEADERS), globalSheetRows(days));
  ws.columns.forEach((c, i) => { c.width = [12, 24, 18, 36, 14, 14, 14][i]; });
  const byStation = new Map<string, number>();
  days.forEach((d) => Object.entries(d.byStation).forEach(([k, v]) => byStation.set(k, (byStation.get(k) ?? 0) + v)));
  const dest = [...byStation].sort((a, b) => b[1] - a[1]).slice(0, 15);
  await download(wb, `Fiche_globale_${safe(product)}_${from}_au_${to}.xlsx`, {
    title: globalTitle(product, from, to)[0], subtitle: globalTitle(product, from, to)[1], auto: false,
    kpis: days.length ? [{ label: documentLabel("Stock début de journée"), value: days[0].opening, unit: "L" },
      { label: documentLabel("Entrées (L)"), value: days.reduce((t, d) => t + d.inQty, 0) }, { label: documentLabel("Sorties (L)"), value: days.reduce((t, d) => t + d.outQty, 0) },
      { label: documentLabel("Stock fin de journée"), value: days[days.length - 1].closing, unit: "L" }] : [],
    charts: [
      { type: "line", title: documentLabel("Évolution du stock (L)"), labels: days.map((d) => dateFr(d.date).slice(0, 5)), series: [{ name: documentLabel("Stock (L)"), values: days.map((d) => d.closing) }] },
      { type: "bar", title: documentLabel("Entrées et sorties par jour (L)"), labels: days.map((d) => dateFr(d.date).slice(0, 5)),
        series: [{ name: documentLabel("Entrées (L)"), values: days.map((d) => d.inQty) }, { name: documentLabel("Sorties (L)"), values: days.map((d) => d.outQty) }] },
      { type: "hbar", title: documentLabel("Répartition par destination (L)"), labels: dest.map(([k]) => k), values: dest.map(([, v]) => v) },
    ],
  });
}
export function exportGlobalPdf(days: GsDay[], product: string, from: string, to: string) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const y = headerBlock(doc, globalTitle(product, from, to));
  const cols: Col[] = documentLabels(GLOBAL_HEADERS).map((label, i) => ({ label, w: [24, 42, 34, 82, 30, 30, 30][i], right: i >= 4 }));
  const rows = globalSheetRows(days).map((r) => ({ ...r, cells: r.cells.map((v) => (typeof v === "number" ? n0(v) : v)) }));
  const end = table(doc, y, cols, rows);
  signatures(doc, end + 2, [documentLabel("LE RESPONSABLE DÉPÔT"), documentLabel("LE DIRECTEUR EXPLOITATION")]);
  doc.save(`Fiche_globale_${safe(product)}_${from}_au_${to}.pdf`);
}
