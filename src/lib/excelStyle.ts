/**
 * Charte Excel commune : habillage aux couleurs de la société (titres, en-têtes, totaux, lignes alternées)
 * et feuille « Synthèse visuelle » (indicateurs + graphiques). Les valeurs des cellules ne sont jamais modifiées.
 */
import type ExcelJS from "exceljs";
import { documentFooter, getActiveBrand, hslToRgb } from "@/lib/branding";
import { documentLabel, documentLocale, getDocumentLanguage, type DocumentLanguage } from "@/lib/documentLanguage";
import { renderChart, type ChartSpec } from "@/lib/excelCharts";

export type { ChartSpec };
export interface Kpi { label: string; value: string | number; unit?: string }
export interface StyleOptions {
  /** Titre du rapport (feuille de synthèse, et feuilles qui commencent directement par un tableau). */
  title?: string;
  subtitle?: string;
  kpis?: Kpi[];
  charts?: ChartSpec[];
  /** Graphiques et indicateurs déduits des tableaux (défaut : oui). */
  auto?: boolean;
  /** Feuille de synthèse visuelle (défaut : oui ; non pour les formulaires officiels). */
  dashboard?: boolean;
  /** Ne jamais insérer de lignes de titre (fichiers dont la structure est relue à l'import). */
  keepLayout?: boolean;
  language?: DocumentLanguage;
}
export interface SheetTable { sheet: string; headers: string[]; rows: unknown[][]; totals: unknown[][] }

type Rgb = [number, number, number];
const argb = (c: Rgb) => "FF" + c.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("").toUpperCase();
const mix = (c: Rgb, w: number): Rgb => c.map((x) => x + (255 - x) * w) as Rgb;
const lum = ([r, g, b]: Rgb) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

export function excelTheme() {
  const brand = getActiveBrand();
  const primary = hslToRgb(brand.primaryColor, [0, 87, 184]);
  const secondary = hslToRgb(brand.secondaryColor, [106, 184, 21]);
  return {
    primary, secondary,
    primaryArgb: argb(primary), secondaryArgb: argb(secondary),
    onPrimary: lum(primary) > 0.62 ? "FF111827" : "FFFFFFFF",
    tint: argb(mix(primary, 0.86)), soft: argb(mix(primary, 0.94)),
    ink: "FF1F2937", muted: "FF6B7280", line: "FFD5DAE1", zebra: "FFF6F8FA", negative: "FFC81E1E",
  };
}
type Theme = ReturnType<typeof excelTheme>;

const filled = (v: unknown) => v !== null && v !== undefined && v !== "";
const text = (v: unknown) => (v && typeof v === "object" && "richText" in (v as object)
  ? ((v as { richText: { text: string }[] }).richText ?? []).map((x) => x.text).join("") : String(v ?? ""));
const solid = (color: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb: color } });
const TOTAL = /^\s*(total|cumul|sous-total|sub-?total)/i;
const VARIANCE = /écart|ecart|variance|gap|différentiel|differential|solde|balance|perte|loss/i;

/** Nombre lisible dans un texte formaté (« 1 234 L », « 12,5 % ») ; sert uniquement aux graphiques. */
export function looseNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const m = v.replace(/[\u00a0\u202f]/g, " ").trim().match(/^(-?\d[\d ]*(?:[.,]\d+)?)\s*(L|%|h|j|FCFA|XOF)?$/i);
  if (!m) return null;
  const n = Number(m[1].replace(/ /g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

const GOOD = /montant|amount|vente|sale|\bCA\b|revenue|chiffre|volume|litre|\(L\)|qté|qty|quantit|stock|sortie|net|TTC|marge|margin|créance|receivable|anomal|provision|collect|supporté|BL|jaug|reçu|received|perte|loss|valeur|value|durée|duration/i;
const AVOID = /index|\bPU\b|prix|price|^date|n°|num|taux|rate|%|capacité|capacity|tolérance|rang|rank/i;
const DATE = /^(\d{1,2}\/\d{1,2}(\/\d{2,4})?|\d{4}-\d{2}(-\d{2})?)$/;
const short = (s: string, n = 24) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

function profile(t: SheetTable) {
  const width = Math.max(t.headers.length, ...t.rows.map((r) => r.length));
  const cols = Array.from({ length: width }, (_, j) => {
    const values = t.rows.map((r) => r[j]).filter(filled);
    const nums = values.filter((v) => looseNumber(v) !== null).length;
    return { j, header: t.headers[j] ?? "", n: values.length, nums, strs: values.length - nums };
  });
  const need = Math.max(2, Math.ceil(t.rows.length * 0.6));
  const category = cols.find((c) => c.strs >= need);
  const numeric = cols.filter((c) => c !== category && c.nums >= need && c.header && !AVOID.test(c.header));
  const good = numeric.filter((c) => GOOD.test(c.header));
  return { category, numeric, good };
}

/** Graphique déduit d'un tableau : évolution si la première colonne est une date, classement sinon. */
export function autoChart(t: SheetTable, prefix = ""): ChartSpec | null {
  if (t.rows.length < 2) return null;
  const { category, numeric, good } = profile(t);
  const pick = good[0] ?? numeric[0];
  if (!category || !pick) return null;
  const label = (r: unknown[]) => text(r[category.j]).trim();
  const title = `${prefix}${pick.header}${category.header ? ` — ${category.header}` : ""}`;
  if (t.rows.length >= 3 && t.rows.filter((r) => DATE.test(label(r))).length >= t.rows.length * 0.8) {
    const series = (good.length ? good : [pick]).slice(0, 2);
    return { type: "line", title: series.length > 1 ? `${prefix}${series.map((s) => s.header).join(" · ")}` : title,
      labels: t.rows.map(label), series: series.map((s) => ({ name: s.header, values: t.rows.map((r) => looseNumber(r[s.j]) ?? 0) })) };
  }
  const sums = new Map<string, number>();
  t.rows.forEach((r) => { const k = label(r); if (k) sums.set(k, (sums.get(k) ?? 0) + (looseNumber(r[pick.j]) ?? 0)); });
  const top = [...sums].filter(([, v]) => v !== 0).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 12);
  if (top.length < 2) return null;
  return { type: "hbar", title, labels: top.map(([k]) => short(k)), values: top.map(([, v]) => v) };
}

/** Indicateurs déduits de la dernière ligne de total du premier tableau qui en a une. */
export function autoKpis(tables: SheetTable[]): Kpi[] {
  for (const t of tables) {
    const total = t.totals[t.totals.length - 1];
    if (!total) continue;
    const { good } = profile(t);
    const out = good.filter((c) => typeof total[c.j] === "number").slice(0, 4).map((c) => ({ label: c.header, value: total[c.j] as number }));
    if (out.length) return out;
  }
  return [];
}

function autoCharts(tables: SheetTable[]): ChartSpec[] {
  const usable = tables.filter((t) => t.headers.some(Boolean));
  const sheets = new Set(usable.map((t) => t.sheet)).size;
  const bySignature = new Map<string, SheetTable[]>();
  usable.forEach((t) => { const k = t.headers.join("|"); bySignature.set(k, [...(bySignature.get(k) ?? []), t]); });
  const out: ChartSpec[] = [];
  for (const group of bySignature.values()) {
    if (out.length >= 6) break;
    if (group.length >= 3 && new Set(group.map((t) => t.sheet)).size === group.length) {
      // Même tableau sur plusieurs feuilles (une par station) : un seul comparatif.
      const pick = group.map((t) => profile(t)).map((p) => p.good[0] ?? p.numeric[0]).find(Boolean);
      if (!pick) continue;
      const rows = group.map((t) => [t.sheet, t.rows.reduce((s, r) => s + (looseNumber(r[pick.j]) ?? 0), 0)] as [string, number])
        .filter(([, v]) => v !== 0).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 15);
      if (rows.length >= 2) out.push({ type: "hbar", title: pick.header, labels: rows.map(([k]) => short(k)), values: rows.map(([, v]) => v) });
      continue;
    }
    for (const t of group) {
      const c = out.length < 6 ? autoChart(t, sheets > 1 ? `${t.sheet} · ` : "") : null;
      if (c) out.push(c);
    }
  }
  return out;
}

/* ---------------- Habillage d'une feuille ---------------- */

function polishSheet(ws: ExcelJS.Worksheet, th: Theme, title?: string, subtitle?: string, keep = false): SheetTable[] {
  const maxCol = Math.max(ws.columnCount, 1);
  let last = ws.rowCount;
  const cellsOf = (r: number) => {
    if (r < 1 || r > last) return [] as ExcelJS.Cell[];
    const row = ws.getRow(r), out: ExcelJS.Cell[] = [];
    for (let c = 1; c <= maxCol; c++) {
      const cell = row.getCell(c);
      if (cell.isMerged && cell.master.address !== cell.address) continue;
      if (filled(cell.value)) out.push(cell);
    }
    return out;
  };
  const isHeader = (cells: ExcelJS.Cell[], r: number, first: boolean) =>
    cells.length >= 2 && cells.every((c) => typeof c.value === "string" && c.font?.bold) && (first || cellsOf(r + 1).length > 0);
  const paint = (r: number, from: number, to: number, fn: (c: ExcelJS.Cell, col: number) => void) => {
    const row = ws.getRow(r);
    for (let c = from; c <= to; c++) fn(row.getCell(c), c);
  };

  let first = 1;
  while (first <= last && !cellsOf(first).length) first++;
  if (first > last) return [];
  let titled = false;
  if (isHeader(cellsOf(first), first, true)) {
    if (title && !keep) { ws.spliceRows(1, 0, [title], [subtitle ?? ""], []); last = ws.rowCount; first = 1; }
    else titled = true;
  }

  interface Open { from: number; to: number; headers: string[]; rows: unknown[][]; totals: unknown[][]; headerEnd: number; lastRow: number; named: boolean; auto: Map<number, ExcelJS.Cell[]> }
  const tables: Open[] = [];
  let cur: Open | null = null, intro = true;
  const edge = { style: "thin" as const, color: { argb: th.line } };

  for (let r = first; r <= last; r++) {
    const cells = cellsOf(r);
    if (!cells.length) { cur = null; continue; }
    const row = ws.getRow(r);
    const from = Number(cells[0].col), to = Number(cells[cells.length - 1].col);

    if (!titled) {
      titled = true;
      paint(r, 1, maxCol, (c) => { c.fill = solid(th.primaryArgb); c.font = { ...c.font, bold: true, size: 14, color: { argb: th.onPrimary } }; c.alignment = { ...c.alignment, vertical: "middle" }; });
      row.height = Math.max(row.height ?? 0, 30);
      continue;
    }
    if (isHeader(cells, r, tables.length === 0)) {
      if (cur && cur.named && cur.headerEnd === r - 1 && !cur.rows.length && !cur.totals.length) { cur.from = Math.min(cur.from, from); cur.to = Math.max(cur.to, to); cur.headerEnd = r; }
      else { cur = { from, to, headers: [], rows: [], totals: [], headerEnd: r, lastRow: r, named: true, auto: new Map() }; tables.push(cur); }
      const t = cur;
      cells.forEach((c) => { t.headers[Number(c.col)] = text(c.value); });
      paint(r, t.from, t.to, (c) => {
        c.fill = solid(th.primaryArgb); c.font = { ...c.font, bold: true, color: { argb: th.onPrimary } };
        c.alignment = { horizontal: "center", vertical: "middle", wrapText: true }; c.border = { top: edge, bottom: edge, left: edge, right: edge };
      });
      row.height = Math.max(row.height ?? 0, 24);
      intro = false;
      continue;
    }
    if (!cur && cells.length === 1 && cells[0].font?.bold) {
      // Intertitre de section
      paint(r, 1, maxCol, (c) => { c.fill = solid(th.tint); c.border = { bottom: { style: "medium", color: { argb: th.primaryArgb } } }; });
      cells[0].font = { ...cells[0].font, bold: true, size: 11, color: { argb: th.ink } };
      row.height = Math.max(row.height ?? 0, 20);
      intro = false;
      continue;
    }
    if (!cur && intro) {
      paint(r, 1, maxCol, (c) => { c.fill = solid(th.soft); c.font = { ...c.font, color: c.font?.color ?? { argb: th.ink } }; });
      continue;
    }
    if (!cur) { cur = { from, to, headers: [], rows: [], totals: [], headerEnd: r - 1, lastRow: r, named: false, auto: new Map() }; tables.push(cur); }
    const t = cur;
    if (!t.named) { t.from = Math.min(t.from, from); t.to = Math.max(t.to, to); }
    const total = cells.every((c) => c.font?.bold) || TOTAL.test(text(cells[0].value));
    const values: unknown[] = [];
    const stripe = t.rows.length % 2 === 1;
    paint(r, t.from, t.to, (c, col) => {
      const v = c.value;
      values[col] = v;
      c.border = { top: total ? { style: "thin", color: { argb: th.primaryArgb } } : edge, bottom: edge, left: edge, right: edge };
      if (total) { c.fill = solid(th.tint); c.font = { ...c.font, bold: true }; }
      else if (stripe) c.fill = solid(th.zebra);
      else if (c.fill && (c.fill as ExcelJS.FillPattern).pattern === "solid") c.fill = { type: "pattern", pattern: "none" };
      if (typeof v === "number") {
        if (!c.numFmt || c.numFmt === "General") t.auto.set(col, [...(t.auto.get(col) ?? []), c]);
        c.alignment = { horizontal: "right", vertical: "middle", ...c.alignment };
        if (v < 0 && !c.font?.color && VARIANCE.test(t.headers[col] ?? "")) c.font = { ...c.font, color: { argb: th.negative } };
      } else c.alignment = { vertical: "middle", ...c.alignment };
    });
    (total ? t.totals : t.rows).push(values);
    t.lastRow = r;
  }

  // Un seul format par colonne : décimales partout dès qu'une valeur en porte.
  tables.forEach((t) => t.auto.forEach((cells) => {
    const fmt = cells.some((c) => !Number.isInteger(c.value)) ? "#,##0.00" : "#,##0";
    cells.forEach((c) => { c.numFmt = fmt; });
  }));
  const named = tables.filter((t) => t.named);
  const split = (ws.views?.[0] as { xSplit?: number } | undefined)?.xSplit;
  if (named.length === 1 && named[0].headerEnd <= 14) {
    const t = named[0];
    if (!split) ws.views = [{ state: "frozen", ySplit: t.headerEnd }];
    if (!ws.autoFilter && t.lastRow > t.headerEnd) ws.autoFilter = { from: { row: t.headerEnd, column: t.from }, to: { row: t.lastRow, column: t.to } };
  } else if (!split) ws.views = [{ state: "normal" }];
  for (let c = 1; c <= maxCol; c++) {
    const col = ws.getColumn(c);
    if (col.width) continue;
    let w = 10;
    col.eachCell((cell, r) => { if (r > first && filled(cell.value)) w = Math.max(w, Math.min(46, text(cell.value).length + 3)); });
    col.width = w;
  }
  ws.properties.tabColor = { argb: th.primaryArgb };
  if (!ws.pageSetup?.fitToPage) ws.pageSetup = { ...ws.pageSetup, orientation: maxCol > 6 ? "landscape" : "portrait", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  ws.headerFooter = { oddFooter: `&L&8${documentFooter().replace(/&/g, "&&")}&R&8&P / &N` };

  return named.map((t) => ({ sheet: ws.name, headers: Array.from({ length: t.to - t.from + 1 }, (_, i) => t.headers[t.from + i] ?? ""),
    rows: t.rows.map((r) => Array.from({ length: t.to - t.from + 1 }, (_, i) => r[t.from + i])),
    totals: t.totals.map((r) => Array.from({ length: t.to - t.from + 1 }, (_, i) => r[t.from + i])) }));
}

/* ---------------- Feuille de synthèse visuelle ---------------- */

const canDraw = () => typeof document !== "undefined" && typeof navigator !== "undefined" && !/jsdom/i.test(navigator.userAgent);

function logoSize(src: string): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth ? { w: img.naturalWidth, h: img.naturalHeight } : null);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function dashboard(wb: ExcelJS.Workbook, th: Theme, o: Required<Pick<StyleOptions, "title" | "subtitle">> & { kpis: Kpi[]; charts: ChartSpec[]; language: DocumentLanguage }) {
  const brand = getActiveBrand();
  const images = canDraw() ? o.charts.map((c) => renderChart(c, { palette: [th.primary, th.secondary], locale: documentLocale(o.language) })).filter(Boolean) as string[] : [];
  if (!o.kpis.length && !images.length) return;
  let name = documentLabel("Synthèse visuelle", o.language);
  while (wb.getWorksheet(name)) name += " ";
  const ws = wb.addWorksheet(name, { views: [{ showGridLines: false }], properties: { tabColor: { argb: th.secondaryArgb } } });
  // Première feuille du classeur.
  wb.worksheets.forEach((w) => { if (w !== ws) (w as unknown as { orderNo: number }).orderNo += 1; });
  (ws as unknown as { orderNo: number }).orderNo = 0;
  const COLS = 12;
  ws.columns = Array.from({ length: COLS }, () => ({ width: 13 }));

  const band = (r: number, value: string, font: Partial<ExcelJS.Font>, fill?: string, height = 22, to = COLS) => {
    ws.mergeCells(r, 1, r, to);
    const c = ws.getCell(r, 1);
    c.value = value; c.font = font; c.alignment = { vertical: "middle", indent: 1 };
    if (fill) for (let i = 1; i <= COLS; i++) ws.getCell(r, i).fill = solid(fill);
    ws.getRow(r).height = height;
  };
  band(1, `${brand.legalName || brand.companyName}${brand.countryName ? ` — ${brand.countryName}` : ""}`, { bold: true, size: 16, color: { argb: th.onPrimary } }, th.primaryArgb, 36);
  band(2, o.title, { bold: true, size: 14, color: { argb: th.ink } }, undefined, 28, COLS - 2);
  band(3, o.subtitle, { size: 10, color: { argb: th.muted } }, undefined, 20, COLS - 2);
  for (let i = 1; i <= COLS; i++) ws.getCell(4, i).fill = solid(th.secondaryArgb);
  ws.getRow(4).height = 4;
  ws.getRow(5).height = 10;
  if (canDraw() && brand.logoUrl?.startsWith("data:image/png")) {
    const size = await logoSize(brand.logoUrl);
    if (size) {
      const h = 44, w = Math.min(170, (size.w / size.h) * h);
      ws.addImage(wb.addImage({ base64: brand.logoUrl, extension: "png" }), { tl: { col: COLS - 2 + 0.2, row: 1.1 }, ext: { width: w, height: h } });
    }
  }

  let r = 6;
  const kpis = o.kpis.slice(0, 8);
  const fmt = (k: Kpi) => `${typeof k.value === "number" ? k.value.toLocaleString(documentLocale(o.language), { maximumFractionDigits: Math.abs(k.value) < 100 ? 2 : 0 }) : k.value}${k.unit ? ` ${k.unit}` : ""}`;
  for (let i = 0; i < kpis.length; i += 4) {
    kpis.slice(i, i + 4).forEach((k, j) => {
      const c0 = j * 3 + 1;
      ws.mergeCells(r, c0, r, c0 + 2); ws.mergeCells(r + 1, c0, r + 1, c0 + 2);
      const label = ws.getCell(r, c0), value = ws.getCell(r + 1, c0);
      label.value = k.label; label.font = { size: 9, color: { argb: th.muted } }; label.alignment = { vertical: "bottom", indent: 1, wrapText: true };
      value.value = fmt(k); value.font = { bold: true, size: 16, color: { argb: th.ink } }; value.alignment = { vertical: "middle", indent: 1 };
      for (const rr of [r, r + 1]) for (let c = c0; c <= c0 + 2; c++) {
        const cell = ws.getCell(rr, c);
        cell.fill = solid(th.soft);
        cell.border = { left: c === c0 ? { style: "thick", color: { argb: th.primaryArgb } } : undefined, right: c === c0 + 2 ? { style: "thick", color: { argb: "FFFFFFFF" } } : undefined };
      }
    });
    ws.getRow(r).height = 22; ws.getRow(r + 1).height = 30; ws.getRow(r + 2).height = 10;
    r += 3;
  }
  images.forEach((img, i) => {
    const row = r - 1 + Math.floor(i / 2) * 17, col = (i % 2) * 6;
    ws.addImage(wb.addImage({ base64: img, extension: "png" }), { tl: { col: col + 0.1, row: row + 0.2 }, ext: { width: 560, height: 320 } });
  });
  ws.pageSetup = { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 1 };
  ws.headerFooter = { oddFooter: `&L&8${documentFooter().replace(/&/g, "&&")}&R&8&P / &N` };
}

/** Habille toutes les feuilles du classeur, ajoute la synthèse visuelle et renvoie le fichier. */
export async function styledBuffer(wb: ExcelJS.Workbook, o: StyleOptions = {}): Promise<ExcelJS.Buffer> {
  try {
    const th = excelTheme();
    const brand = getActiveBrand();
    const language = o.language ?? getDocumentLanguage();
    const stamp = `${documentLabel("Édité le", language)} ${new Date().toLocaleDateString(documentLocale(language))}`;
    const company = `${brand.legalName || brand.companyName}${brand.countryName ? ` — ${brand.countryName}` : ""}`;
    const many = wb.worksheets.length > 1;
    const tables = wb.worksheets.flatMap((ws) =>
      polishSheet(ws, th, o.title ? (many ? `${o.title} — ${ws.name}` : o.title) : ws.name, [company, o.subtitle, stamp].filter(Boolean).join("   ·   "), o.keepLayout));
    wb.creator = brand.companyName;
    if (o.dashboard !== false) {
      const auto = o.auto !== false;
      await dashboard(wb, th, {
        title: o.title ?? wb.worksheets[0]?.name ?? "", subtitle: [o.subtitle, stamp].filter(Boolean).join("   ·   "), language,
        kpis: o.kpis?.length ? o.kpis : auto ? autoKpis(tables) : [],
        charts: [...(o.charts ?? []), ...(auto ? autoCharts(tables) : [])].slice(0, 6),
      });
    }
  } catch (error) {
    // L'habillage ne doit jamais empêcher un export : le classeur brut reste livré.
    console.error("excelStyle", error);
  }
  return wb.xlsx.writeBuffer();
}
