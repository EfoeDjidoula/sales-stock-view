import { documentLocale, documentLabel, documentTemplate } from "@/lib/documentLanguage";
import { jsPDF } from "@/lib/pdf";
import type { PriceStructure } from "@/hooks/usePriceStructures";
import { getActiveBrand, hslToRgb, currencyLabel } from "@/lib/branding";

const textColor: [number, number, number] = [31, 41, 55];
const mutedColor: [number, number, number] = [107, 114, 128];
const headerBg: [number, number, number] = [31, 41, 55];
const stripeBg: [number, number, number] = [249, 250, 251];
const majorBg: [number, number, number] = [255, 237, 213]; // amber-100
const totalBg: [number, number, number] = [254, 215, 170]; // amber-200

const fmt = (n: number | null) =>
  n == null
    ? "-"
    : n.toLocaleString(documentLocale(), { minimumFractionDigits: 0, maximumFractionDigits: 3 });

const dateFr = (d: string) => {
  // Date d'application = J+1 par rapport à la date effective enregistrée
  const dt = new Date(d + "T00:00:00");
  dt.setDate(dt.getDate() + 1);
  return dt.toLocaleDateString(documentLocale(), {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

// Keywords that identify "grandes lignes" (major/subtotal/total rows) to highlight
const MAJOR_KEYWORDS = ["TOTAL", "SOUS-TOTAL", "SOUS TOTAL", "PRIX", "CESSION", "MARGE", "STRUCTURE"];
const TOTAL_KEYWORDS = ["PRIX OFFICIEL", "PRIX DE VENTE", "TOTAL PRIX", "PRIX CESSION"];

const rowStyle = (label: string): "total" | "major" | "normal" => {
  const up = label.toUpperCase();
  if (TOTAL_KEYWORDS.some((k) => up.includes(k))) return "total";
  if (MAJOR_KEYWORDS.some((k) => up.includes(k))) return "major";
  return "normal";
};

export const exportPriceStructurePdf = (s: PriceStructure) => {
  const brand = getActiveBrand();
  const primaryColor: [number, number, number] = hslToRgb(brand.primaryColor);
  const cur = currencyLabel(brand);
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Header
  doc.setFillColor(...primaryColor);
  doc.rect(0, 0, pageWidth, 36, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text(documentLabel("Structure de prix"), pageWidth / 2, 10, { align: "center" });
  doc.setFontSize(10);
  doc.text(brand.legalName, pageWidth / 2, 18, { align: "center" });
  doc.setFontSize(18);
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.text(s.label || documentTemplate`Structure ${s.country}`, pageWidth / 2, 26, { align: "center" });

  let y = 48;
  doc.setTextColor(...textColor);
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text(documentTemplate`Pays : ${s.country}`, 20, y);
  doc.text(documentTemplate`Date d'application : ${dateFr(s.effective_date)}`, pageWidth - 20, y, { align: "right" });
  y += 8;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...mutedColor);
  doc.text(documentTemplate`Statut : ${s.is_active ? "Active" : "Inactive"}`, 20, y);
  y += 10;

  // Selling prices highlight
  doc.setDrawColor(229, 231, 235);
  doc.setFillColor(255, 247, 237);
  doc.roundedRect(20, y, pageWidth - 40, 20, 3, 3, "F");
  doc.setTextColor(...textColor);
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text(documentTemplate`Prix Super : ${fmt(s.super_price)} ${cur}`, 28, y + 12);
  doc.text(documentTemplate`Prix Gasoil : ${fmt(s.gasoil_price)} ${cur}`, pageWidth / 2 + 4, y + 12);
  y += 32;

  // Table layout — dynamic row height so everything fits on a single page
  const marginX = 20;
  const bottomMargin = 14;
  const tableW = pageWidth - marginX * 2;
  const colSuperX = pageWidth - 90;
  const colGasoilX = pageWidth - marginX;
  const labelX = marginX + 4;

  // Number of rows = header + all elements
  const totalRows = s.elements.length + 1;
  const available = pageHeight - bottomMargin - y;
  const rowH = Math.max(4, Math.min(9, available / totalRows));
  const fontSize = Math.max(6, Math.min(9, rowH - 2));
  const textOffset = rowH / 2 + fontSize * 0.35;

  const drawTableHeader = () => {
    doc.setFillColor(...headerBg);
    doc.rect(marginX, y, tableW, rowH, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(Math.min(10, fontSize + 1));
    doc.setFont("helvetica", "bold");
    doc.text(documentLabel("Élément"), labelX, y + textOffset);
    doc.text("Super", colSuperX, y + textOffset, { align: "right" });
    doc.text(documentLabel("Gasoil"), colGasoilX - 4, y + textOffset, { align: "right" });
    y += rowH;
  };

  drawTableHeader();

  doc.setFontSize(fontSize);
  s.elements.forEach((el, index) => {
    const style = rowStyle(el.label);

    // Row background
    if (style === "total") {
      doc.setFillColor(...totalBg);
      doc.rect(marginX, y, tableW, rowH, "F");
    } else if (style === "major") {
      doc.setFillColor(...majorBg);
      doc.rect(marginX, y, tableW, rowH, "F");
    } else if (index % 2 === 0) {
      doc.setFillColor(...stripeBg);
      doc.rect(marginX, y, tableW, rowH, "F");
    }

    doc.setTextColor(...textColor);
    doc.setFont("helvetica", style === "normal" ? "normal" : "bold");
    const label = doc.splitTextToSize(el.label, colSuperX - labelX - 25) as string[];
    doc.text(label[0], labelX, y + textOffset);
    doc.text(fmt(el.super), colSuperX, y + textOffset, { align: "right" });
    doc.text(fmt(el.gasoil), colGasoilX - 4, y + textOffset, { align: "right" });

    // Row separator
    doc.setDrawColor(229, 231, 235);
    doc.line(marginX, y + rowH, marginX + tableW, y + rowH);
    y += rowH;
  });

  // Outer table border
  doc.setDrawColor(...mutedColor);

  const safe = (s.label || `structure_${s.country}_${s.effective_date}`)
    .replace(/[^a-z0-9]+/gi, "_")
    .toLowerCase();
  doc.save(`${safe}.pdf`);
};
