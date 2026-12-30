import { styledBuffer } from "@/lib/excelStyle";
import ExcelJS from "exceljs";
import { supabase } from "@/integrations/supabase/client";
import { jsPDF } from "@/lib/pdf";
import { CLAIM_LABEL, claimZoneSummary, collectedRate, peqDifferential, type ClaimStatus } from "@/lib/perequation";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const db = supabase as any; // eslint-disable-line @typescript-eslint/no-explicit-any
const fmt = (v: number) => Math.round(v).toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ");
const sign = (v: number) => (v > 0 ? "+" : "") + fmt(v);
const d = (v?: string | null) => (v ? v.slice(0, 10).split("-").reverse().join("/") : "—");
const pName = (p: string) => (p === "gasoil" ? "Gasoil" : "Super");

/** Charge les lignes figées d'une réclamation et leur taux collecté (structure de prix en vigueur à la date de dépotage). */
export async function loadClaimDossier(claim: Row) {
  const [e, z, s, ps, ev] = await Promise.all([
    db.from("perequation_entries").select("*").eq("claim_id", claim.id).order("delivery_date"),
    db.from("perequation_zones").select("id,name").eq("tenant_id", claim.tenant_id).eq("country_id", claim.country_id),
    db.from("stations").select("id,name,perequation_locality").eq("tenant_id", claim.tenant_id).eq("country_id", claim.country_id),
    db.from("price_structures").select("effective_date,elements").eq("tenant_id", claim.tenant_id).eq("country_id", claim.country_id).eq("is_active", true),
    db.from("perequation_claim_events").select("*").eq("claim_id", claim.id).order("created_at"),
  ]);
  const err = [e, z, s, ps, ev].find((r) => r.error)?.error;
  if (err) throw err;
  const zone = new Map((z.data ?? []).map((x: Row) => [x.id, x.name]));
  const st = new Map((s.data ?? []).map((x: Row) => [x.id, x]));
  const lines = (e.data ?? []).map((l: Row) => {
    const rate = collectedRate(ps.data ?? [], l.delivery_date, l.product_type);
    if (rate === null) throw new Error(`Aucun taux de péréquation dans la structure de prix au ${d(l.delivery_date)}.`);
    const c = peqDifferential(Number(l.quantity_liters), Number(l.rate_per_liter), rate);
    return { ...l, collected_rate: rate, provision: c.provision, collected: c.collected as number, differential: c.differential as number,
      zone_name: zone.get(l.zone_id) ?? "Sans zone", station_name: (st.get(l.station_id) as Row)?.name ?? "—", locality: (st.get(l.station_id) as Row)?.perequation_locality ?? "—" };
  });
  if (!lines.length) throw new Error("Aucune ligne rattachée à cette réclamation.");
  const summary = claimZoneSummary(lines).map((x) => ({ ...x, zone_name: zone.get(x.zone_id) ?? "Sans zone" }));
  return { lines, summary, events: ev.data ?? [] };
}

const HEAD = ["Date dépotage", "N° BL", "Station", "Localité", "Zone", "Produit", "Quantité (L)", "Tarif (F/L)", "Taux collecté (F/L)", "Provision transport", "Péréquation collectée", "Différentiel"];
type Dossier = Awaited<ReturnType<typeof loadClaimDossier>>;

export async function exportClaimPdf(claim: Row, x: Dossier, brand: { company?: string }) {
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    doc.documentLanguage = "fr";
  const W = doc.internal.pageSize.getWidth();
  const red: [number, number, number] = [200, 30, 30], green: [number, number, number] = [20, 140, 60];
  const df = Number(claim.differential_amount);
  doc.setFont("helvetica", "bold"); doc.setFontSize(15);
  doc.text("DOSSIER DE RÉCLAMATION — PÉRÉQUATION TRANSPORT", W / 2, 14, { align: "center" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(10);
  doc.text(`À l'attention de la Caisse de Péréquation Transport`, W / 2, 20, { align: "center" });
  autoTable(doc, {
    startY: 26, theme: "grid", styles: { fontSize: 9, cellPadding: 1.6, lineWidth: 0.1 }, tableWidth: 180, margin: { left: (W - 180) / 2 },
    body: [
      ["Distributeur", brand.company ?? "—", "N° réclamation", claim.number],
      ["Période", `${d(claim.period_from)} au ${d(claim.period_to)}`, "Statut", CLAIM_LABEL[claim.status as ClaimStatus] ?? claim.status],
      ["Nombre de dépotages", String(claim.lines_count), "Volume total (L)", fmt(Number(claim.volume_liters))],
      ["Provision frais de transport", `${fmt(Number(claim.provision_amount))} FCFA`, "Péréquation collectée", `${fmt(Number(claim.collected_amount))} FCFA`],
      ["Différentiel net", `${sign(df)} FCFA`, "Sens", df < 0 ? "À recevoir de la Caisse" : df > 0 ? "À reverser à la Caisse" : "Équilibré"],
    ],
    columnStyles: { 0: { fontStyle: "bold", fillColor: [240, 240, 240] }, 2: { fontStyle: "bold", fillColor: [240, 240, 240] } },
    didParseCell: (h: Row) => { if (h.row.index === 4 && h.column.index === 1) { h.cell.styles.fontStyle = "bold"; h.cell.styles.textColor = df > 0 ? red : df < 0 ? green : 20; } },
  });
  let y = (doc as Row).lastAutoTable.finalY + 6;
  doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.text("Synthèse par zone et produit", 14, y);
  autoTable(doc, {
    startY: y + 2, theme: "grid", styles: { fontSize: 8, lineWidth: 0.1 }, headStyles: { fillColor: [0, 87, 184] },
    head: [["Zone", "Produit", "Dépotages", "Volume (L)", "Provision", "Collectée", "Différentiel"]],
    body: x.summary.map((s) => [s.zone_name, pName(s.product_type), String(s.count), fmt(s.litres), fmt(s.provision), fmt(s.collected), sign(s.differential)]),
    columnStyles: { 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right" }, 6: { halign: "right" } },
    didParseCell: (h: Row) => { if (h.section === "body" && h.column.index === 6) { const v = x.summary[h.row.index].differential; h.cell.styles.textColor = v > 0 ? red : v < 0 ? green : 20; h.cell.styles.fontStyle = "bold"; } },
  });
  doc.addPage();
  doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.text(`Détail des dépotages — ${claim.number}`, 14, 14);
  const tot = x.lines.reduce((a, l) => ({ q: a.q + Number(l.quantity_liters), p: a.p + l.provision, c: a.c + l.collected, d: a.d + l.differential }), { q: 0, p: 0, c: 0, d: 0 });
  autoTable(doc, {
    startY: 18, theme: "grid", styles: { fontSize: 7, cellPadding: 1, lineWidth: 0.1 }, headStyles: { fillColor: [0, 87, 184] },
    head: [HEAD],
    body: x.lines.map((l) => [d(l.delivery_date), l.bl_number ?? "—", l.station_name, l.locality, l.zone_name, pName(l.product_type), fmt(Number(l.quantity_liters)), fmt(Number(l.rate_per_liter)), fmt(l.collected_rate), fmt(l.provision), fmt(l.collected), sign(l.differential)]),
    foot: [["", "", "", "", "", "TOTAL", fmt(tot.q), "", "", fmt(tot.p), fmt(tot.c), sign(tot.d)]],
    footStyles: { fillColor: [235, 235, 235], textColor: 20, fontStyle: "bold" },
    columnStyles: Object.fromEntries([6, 7, 8, 9, 10, 11].map((i) => [i, { halign: "right" }])),
    didParseCell: (h: Row) => { if (h.column.index === 11 && (h.section === "body" || h.section === "foot")) { const v = h.section === "body" ? x.lines[h.row.index].differential : tot.d; h.cell.styles.textColor = v > 0 ? red : v < 0 ? green : 20; h.cell.styles.fontStyle = "bold"; } },
  });
  y = (doc as Row).lastAutoTable.finalY + 8;
  if (x.events.length) {
    autoTable(doc, { startY: y, theme: "grid", styles: { fontSize: 7.5, lineWidth: 0.1 }, tableWidth: 180, head: [["Date", "Étape", "Par", "Commentaire / référence"]],
      body: x.events.map((e: Row) => [new Date(e.created_at).toLocaleString("fr-FR"), e.to_status ? CLAIM_LABEL[e.to_status as ClaimStatus] : e.action, e.author_name ?? "—", [e.data?.reference, e.data?.reason].filter(Boolean).join(" · ") || "—"]) });
    y = (doc as Row).lastAutoTable.finalY + 8;
  }
  if (y > doc.internal.pageSize.getHeight() - 40) { doc.addPage(); y = 20; }
  doc.setFontSize(9); doc.setFont("helvetica", "normal");
  doc.text("Le Responsable Logistique", 20, y); doc.text("Le Directeur d'Exploitation", W / 2 - 25, y); doc.text("Visa de la Caisse de Péréquation", W - 80, y);
  doc.save(`reclamation-perequation_${claim.number}.pdf`);
}

export async function exportClaimXlsx(claim: Row, x: Dossier) {
  const wb = new ExcelJS.Workbook();
  const s1 = wb.addWorksheet("Synthèse");
  s1.addRow([`Réclamation ${claim.number} — période du ${d(claim.period_from)} au ${d(claim.period_to)}`]).font = { bold: true, size: 13 };
  s1.addRow(["Statut", CLAIM_LABEL[claim.status as ClaimStatus] ?? claim.status]);
  s1.addRow(["Différentiel net (FCFA)", Number(claim.differential_amount)]);
  s1.addRow([]);
  s1.addRow(["Zone", "Produit", "Dépotages", "Volume (L)", "Provision", "Collectée", "Différentiel"]).font = { bold: true };
  x.summary.forEach((s) => s1.addRow([s.zone_name, pName(s.product_type), s.count, s.litres, s.provision, s.collected, s.differential]));
  s1.columns.forEach((c) => { c.width = 18; });
  const s2 = wb.addWorksheet("Détail");
  s2.addRow(HEAD).font = { bold: true };
  x.lines.forEach((l) => {
    const r = s2.addRow([d(l.delivery_date), l.bl_number ?? "", l.station_name, l.locality, l.zone_name, pName(l.product_type), Number(l.quantity_liters), Number(l.rate_per_liter), l.collected_rate, l.provision, l.collected, l.differential]);
    r.getCell(12).font = { bold: true, color: { argb: l.differential > 0 ? "FFC81E1E" : l.differential < 0 ? "FF148C3C" : "FF000000" } };
  });
  s2.columns.forEach((c) => { c.width = 16; });
  const blob = new Blob([await styledBuffer(wb, { dashboard: false, language: "fr" })], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `reclamation-perequation_${claim.number}.xlsx`; a.click(); URL.revokeObjectURL(a.href);
}
