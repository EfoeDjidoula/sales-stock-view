import type ExcelJS from "exceljs";

export interface GridRow { name: string; distance: number | null; rate: number; tier: string | null }
export interface StationMatch { station_id: string; station_name: string; locality: string | null; found: boolean; rate: number | null }
export interface GridParse { grid: GridRow[]; stations: StationMatch[]; warnings: string[] }

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export const cellValue = (v: unknown): unknown => {
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("result" in o) return o.result;
    if ("richText" in o) return (o.richText as { text: string }[]).map((t) => t.text).join("");
    if ("text" in o) return o.text;
  }
  return v;
};
const txt = (v: unknown) => { const x = cellValue(v); return x == null ? "" : String(x).trim(); };
const num = (v: unknown) => { const x = cellValue(v); if (x == null || x === "") return null; const n = Number(String(x).replace(/\s/g, "").replace(",", ".")); return Number.isFinite(n) ? n : null; };

type Rows = unknown[][];
const findHeader = (rows: Rows, need: string[]) => {
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const h = rows[i].map((c) => norm(txt(c)));
    const idx = need.map((n) => h.findIndex((c) => c.startsWith(n)));
    if (idx.every((x) => x >= 0)) return { row: i, idx, h };
  }
  return null;
};

/** Pure parser for rows (tested); grid rows need Localité + Tarif, station rows Station + Localité retenue. */
export function parseGridRows(gridRows: Rows, stationRows: Rows | null, stations: { id: string; name: string; currentLocality?: string | null }[]): GridParse {
  const warnings: string[] = [];
  const grid: GridRow[] = [];
  const hdr = findHeader(gridRows, ["localite", "tarif"]);
  if (hdr) {
    const dist = hdr.h.findIndex((c) => c.startsWith("distance"));
    const zone = hdr.h.findIndex((c) => c.startsWith("zone") || c.startsWith("classe"));
    const seen = new Map<string, number>();
    for (const r of gridRows.slice(hdr.row + 1)) {
      const name = txt(r[hdr.idx[0]]); const rate = num(r[hdr.idx[1]]);
      if (!name || rate == null) continue;
      if (rate < 0) { warnings.push(`Tarif négatif ignoré : ${name}`); continue; }
      const k = norm(name);
      if (seen.has(k)) { warnings.push(`Localité en double ignorée : ${name}`); continue; }
      seen.set(k, rate);
      grid.push({ name, distance: dist >= 0 ? num(r[dist]) : null, rate, tier: zone >= 0 ? txt(r[zone]) || null : null });
    }
  }
  const byName = new Map(grid.map((g) => [norm(g.name), g]));
  const wanted = new Map<string, string>();
  if (stationRows) {
    const sh = findHeader(stationRows, ["station", "localite retenue"]);
    if (sh) for (const r of stationRows.slice(sh.row + 1)) { const s = txt(r[sh.idx[0]]); const l = txt(r[sh.idx[1]]); if (s && l) wanted.set(norm(s), l); }
  }
  const matches = stations.map((s) => {
    const loc = wanted.get(norm(s.name)) ?? s.currentLocality ?? null;
    const g = loc ? byName.get(norm(loc)) : undefined;
    return { station_id: s.id, station_name: s.name, locality: g?.name ?? loc, found: !!g, rate: g?.rate ?? null };
  });
  return { grid, stations: matches, warnings };
}

const sheetRows = (ws?: ExcelJS.Worksheet): Rows | null => {
  if (!ws) return null;
  const out: Rows = [];
  ws.eachRow({ includeEmpty: true }, (row) => { out.push((row.values as unknown[]).slice(1)); });
  return out;
};

export function parseGridWorkbook(wb: ExcelJS.Workbook, stations: { id: string; name: string; currentLocality?: string | null }[]): GridParse {
  const find = (re: RegExp) => wb.worksheets.find((w) => re.test(norm(w.name)));
  const gridWs = find(/^grille/) ?? wb.worksheets.find((w) => findHeader(sheetRows(w) ?? [], ["localite", "tarif"]));
  return parseGridRows(sheetRows(gridWs) ?? [], sheetRows(find(/rapprochement|station/)), stations);
}
