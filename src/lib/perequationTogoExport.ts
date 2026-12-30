import { styledBuffer } from "@/lib/excelStyle";
import ExcelJS from "exceljs";
import { jsPDF } from "@/lib/pdf";
import { gpsText, togoTotals, togoZoneSummary, type TogoLine } from "@/lib/perequationTogo";

const fmt = (v: number | null) => v == null ? "—" : Math.round(v).toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ");
const d = (v: string) => v.slice(0, 10).split("-").reverse().join("/");
const p = (v: string) => (v === "gasoil" ? "Gasoil" : "Super");
export const TOGO_HEAD = ["Date", "N° BE", "N° BL", "Camion", "Site livré", "Localité", "Zone", "Coordonnées GPS", "Produit",
  "Quantité (A) L", "Taux transport réel (B)", "Transport supporté C = A×B", "Différentiel collecté D = A×E", "Solde net F = D−C"];
const row = (l: TogoLine) => [d(l.delivery_date), l.be_number ?? "", l.bl_number ?? "", l.truck ?? "", l.site ?? "", l.locality ?? "", l.zone ?? "",
  gpsText(l.gps_lat, l.gps_lng), p(l.product), l.quantity, l.transport_rate, l.supported, l.collected, l.net];

interface Meta { company: string; from: string; to: string }

export async function exportTogoXlsx(lines: TogoLine[], m: Meta) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Déclaration");
  ws.addRow(["FICHE DE DÉCLARATIONS — MÉCANISME DE GESTION DE LA PÉRÉQUATION TRANSPORT DES PRODUITS PÉTROLIERS AU TOGO"]).font = { bold: true, size: 12 };
  ws.addRow([`Société : ${m.company}`]);
  ws.addRow([`Période : du ${d(m.from)} au ${d(m.to)}`]);
  ws.addRow([]);
  const h = ws.addRow(TOGO_HEAD);
  h.font = { bold: true }; h.alignment = { wrapText: true, vertical: "middle" };
  lines.forEach((l) => ws.addRow(row(l)));
  const t = togoTotals(lines);
  const tr = ws.addRow(["TOTAL", "", "", "", "", "", "", "", "", t.litres, "", t.supported, t.collected, t.net]);
  tr.font = { bold: true };
  ws.columns.forEach((c, i) => { c.width = [11, 14, 14, 12, 26, 14, 10, 24, 9, 13, 12, 16, 16, 16][i]; });
  [10, 11, 12, 13, 14].forEach((i) => { ws.getColumn(i).numFmt = i === 11 ? "#,##0.00" : "#,##0"; });
  const s = wb.addWorksheet("Synthèse par zone");
  s.addRow(["Zone", "Taux transport (B)", "Volume (L)", "Supporté (C)", "Collecté (D)", "Solde (F)"]).font = { bold: true };
  togoZoneSummary(lines).forEach((z) => s.addRow([z.zone, z.rate, z.litres, z.supported, z.collected, z.net]));
  s.addRow(["TOTAL", "", t.litres, t.supported, t.collected, t.net]).font = { bold: true };
  s.columns.forEach((c) => { c.width = 18; });
  const buf = await styledBuffer(wb, { dashboard: false, language: "fr" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  a.download = `declaration-perequation-togo_${m.from}_${m.to}.xlsx`;
  a.click(); URL.revokeObjectURL(a.href);
}

export async function exportTogoPdf(lines: TogoLine[], m: Meta) {
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    doc.documentLanguage = "fr";
  const W = doc.internal.pageSize.getWidth();
  doc.setFont("helvetica", "bold"); doc.setFontSize(12);
  doc.text("FICHE DE DÉCLARATIONS — PÉRÉQUATION TRANSPORT DES PRODUITS PÉTROLIERS AU TOGO", W / 2, 12, { align: "center" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  doc.text(`${m.company} — période du ${d(m.from)} au ${d(m.to)}`, W / 2, 18, { align: "center" });
  const t = togoTotals(lines);
  const red: [number, number, number] = [200, 30, 30], green: [number, number, number] = [20, 140, 60];
  autoTable(doc, {
    startY: 22, theme: "grid", styles: { fontSize: 6, cellPadding: 1 }, headStyles: { fillColor: [40, 40, 40] },
    head: [TOGO_HEAD],
    body: [...lines.map((l) => row(l).map((v, i) => (i >= 9 && typeof v === "number" ? (i === 10 ? String(v) : fmt(v)) : v ?? "—"))),
      ["TOTAL", "", "", "", "", "", "", "", "", fmt(t.litres), "", fmt(t.supported), fmt(t.collected), fmt(t.net)]],
    didParseCell: (c) => {
      if (c.section === "body" && c.column.index === 13) {
        const v = c.row.index < lines.length ? lines[c.row.index].net : t.net;
        if (v != null && v !== 0) c.cell.styles.textColor = v > 0 ? red : green;
      }
      if (c.section === "body" && c.row.index === lines.length) c.cell.styles.fontStyle = "bold";
    },
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let y = (doc as any).lastAutoTable.finalY + 14;
  if (y > doc.internal.pageSize.getHeight() - 25) { doc.addPage(); y = 25; }
  doc.text("Le Responsable Logistique", 20, y); doc.text("Le Directeur d'Exploitation", W / 2 - 25, y); doc.text("Visa du Mécanisme de péréquation", W - 80, y);
  doc.save(`declaration-perequation-togo_${m.from}_${m.to}.pdf`);
}
