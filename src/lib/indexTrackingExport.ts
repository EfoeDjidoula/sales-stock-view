/**
 * Mise en page du fichier « Suivi des index » (31 colonnes, modèle d'origine) :
 * une ligne par pistolet, index jamais additionnés ni fusionnés ; seuls le cumul, la sortie réelle,
 * le prix, le montant, le détail des ventes et le suivi de stock sont fusionnés (par cuve, produit ou journée).
 */
export type Fuel = "super" | "gasoil";
export type Cell = string | number | Date | null;
/** Fusion relative au bloc : [ligne début, colonne début, ligne fin, colonne fin], base 0. */
export type Merge = [number, number, number, number];

export interface TrackPump { id: string; name: string; position: number; productType: string; tankId: string | null }
export interface TrackTank { id: string; name: string; capacity: number; productType: string }
export interface PumpLine { pumpId: string; tankId: string | null; productType: string; depart: number; arrivee: number; retour: number }
export interface TankReading { tankId: string; ouverture: number; depotage: number; reception: number; refs: string | null; sortie: number; cloture: number | null; jauge: number; ecart: number | null }
export interface Reception { tankId: string; reference: string; bl: string | null; driver: string | null; qty: number; measured: number }
export interface DaySales {
  autoconso: number; bonsClients: number; tickets: number; cartes: number; momo: number;
  aVerser: number | null; banque: number; ecart: number | null; banqueNom: string; bv: string; venteGlobale: number | null;
}
export interface DayInput {
  date: string;
  pumps: PumpLine[];
  readings: TankReading[];
  receptions: Reception[];
  prices: Record<Fuel, number>;
  sales: DaySales;
}
export interface DayBlock {
  rows: Cell[][];
  merges: Merge[];
  liters: Record<Fuel, number>;
  amount: number;
  /** Historique à plat : une ligne par pistolet. */
  pistols: { product: string; label: string; pump: string; tank: string; depart: number; arrivee: number; quantite: number; retour: number; sortie: number }[];
}

export const COLS = 31;
export const HEADERS_ROW_1: string[] = (() => {
  const r = Array(COLS).fill("");
  r[1] = "INDEX"; r[8] = "VENTE"; r[21] = "SUIVI STOCK";
  return r;
})();
/** Fusions de la ligne de groupes (base 0) : INDEX, VENTE, SUIVI STOCK. */
export const HEADER_MERGES: Merge[] = [[0, 1, 0, 7], [0, 8, 0, 20], [0, 21, 0, 30]];
export const HEADERS_ROW_2 = [
  "DATE", "PRODUITS", "ARRIVEE", "DEPART", "QUANTITE", "CUMUL", "RET EN CUVE", "SORTIE REELLE",
  "PU", "MONTANT", "AUTOCONSOMMATION", "BONS CLIENTS & TRANS", "BONS DE VALEUR", "CARTES PREPAYEES", "VENTE RELLE",
  "VERSEMENT MOMO", "LIQUIDITE", "VERSEMENT BANQUE", "ECART", "BANQUE", "NUM BV",
  "CUVES", "STOCK OUVERTURE", "DEPOTAGE", "N°BL", "CHAUFFEUR", "ECART AP DEPOTAGE",
  "SORTIE", "STOCK CLOTURE", "JAUGE DU JOUR", "ECART",
];

export const r2 = (v: number) => Math.round((Number(v) || 0) * 100) / 100;
const PRODUCT_LABEL: Record<string, string> = { super: "SUPER", gasoil: "GASOIL" };
const productRank = (p: string) => (p === "super" ? 0 : p === "gasoil" ? 1 : 2);

/** « S1 » → « SUPER 1 », « G2 » → « GASOIL 2 » ; tout autre nom de pistolet est repris tel quel. */
export function pistolLabel(name: string, productType: string): string {
  const n = (name || "").trim().toUpperCase();
  const m = n.match(/^([SG])\s*(\d+)$/);
  if (m) return `${m[1] === "S" ? "SUPER" : "GASOIL"} ${Number(m[2])}`;
  return n || PRODUCT_LABEL[productType] || "—";
}
export const tankLabel = (t: TrackTank | undefined, locale = "fr-FR") =>
  !t ? "—" : t.capacity > 0 ? `${t.name} (${t.capacity.toLocaleString(locale)} L)` : t.name;
/** Date sans heure (midi UTC évité : Excel stocke un numéro de jour). */
export const dayDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);

const uniq = (values: (string | null | undefined)[]) => [...new Set(values.map((v) => (v ?? "").trim()).filter(Boolean))].join(" ; ");

export function buildDayBlock(day: DayInput, pumps: TrackPump[], tanks: TrackTank[], totalLabel = "TOTAL", locale = "fr-FR"): DayBlock {
  const pumpById = new Map(pumps.map((p) => [p.id, p]));
  const tankById = new Map(tanks.map((t) => [t.id, t]));
  const tankOrder = new Map([...tanks].sort((a, b) => a.name.localeCompare(b.name, "fr", { numeric: true })).map((t, i) => [t.id, i]));
  const readingByTank = new Map(day.readings.map((r) => [r.tankId, r]));

  // Pistolets regroupés par produit puis par cuve, dans l'ordre des positions.
  const lines = day.pumps.map((l) => {
    const pump = pumpById.get(l.pumpId);
    const tankId = l.tankId ?? pump?.tankId ?? null;
    const product = tankById.get(tankId ?? "")?.productType ?? l.productType ?? pump?.productType ?? "";
    return { ...l, tankId, product, name: pump?.name ?? "", position: pump?.position ?? 999 };
  });
  interface Group { product: string; tankId: string | null; lines: typeof lines }
  const groups = new Map<string, Group>();
  const groupOf = (product: string, tankId: string | null) => {
    const k = `${product}|${tankId ?? ""}`;
    if (!groups.has(k)) groups.set(k, { product, tankId, lines: [] });
    return groups.get(k)!;
  };
  lines.forEach((l) => groupOf(l.product, l.tankId).lines.push(l));
  // Une cuve jaugée sans pistolet saisi garde sa ligne de suivi de stock.
  day.readings.forEach((r) => groupOf(tankById.get(r.tankId)?.productType ?? "", r.tankId));
  const ordered = [...groups.values()].sort((a, b) =>
    productRank(a.product) - productRank(b.product) || a.product.localeCompare(b.product)
    || (tankOrder.get(a.tankId ?? "") ?? 999) - (tankOrder.get(b.tankId ?? "") ?? 999));
  ordered.forEach((g) => g.lines.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, "fr", { numeric: true })));

  const rows: Cell[][] = [];
  const merges: Merge[] = [];
  const pistols: DayBlock["pistols"] = [];
  const liters: Record<Fuel, number> = { super: 0, gasoil: 0 };
  const span = (from: number, to: number, cols: number[]) => { if (to > from) cols.forEach((c) => merges.push([from, c, to, c])); };
  let amount = 0;

  let i = 0;
  while (i < ordered.length) {
    const product = ordered[i].product;
    const productStart = rows.length;
    let productOut = 0;
    for (; i < ordered.length && ordered[i].product === product; i++) {
      const g = ordered[i];
      const tank = tankById.get(g.tankId ?? "");
      const reading = readingByTank.get(g.tankId ?? "");
      const start = rows.length;
      const cumul = r2(g.lines.reduce((s, l) => s + (l.arrivee - l.depart), 0));
      const sortie = r2(cumul - g.lines.reduce((s, l) => s + l.retour, 0));
      productOut += sortie;
      const count = Math.max(1, g.lines.length);
      for (let k = 0; k < count; k++) {
        const l = g.lines[k];
        const row: Cell[] = Array(COLS).fill(null);
        if (l) {
          const label = pistolLabel(l.name, product);
          const q = r2(l.arrivee - l.depart);
          row[1] = label; row[2] = r2(l.arrivee); row[3] = r2(l.depart); row[4] = q;
          row[6] = l.retour ? r2(l.retour) : null;
          pistols.push({ product: PRODUCT_LABEL[product] ?? product.toUpperCase(), label, pump: l.name, tank: tankLabel(tank, locale),
            depart: r2(l.depart), arrivee: r2(l.arrivee), quantite: q, retour: r2(l.retour), sortie: r2(q - l.retour) });
        } else row[1] = "—";
        if (k === 0) {
          const recs = day.receptions.filter((x) => x.tankId === g.tankId);
          const depotage = reading ? reading.depotage : recs.reduce((s, x) => s + x.qty, 0);
          const reception = reading ? reading.reception : recs.reduce((s, x) => s + x.measured, 0);
          row[5] = cumul; row[7] = sortie;
          row[21] = tankLabel(tank, locale);
          row[22] = reading ? r2(reading.ouverture) : null;
          row[23] = depotage > 0 ? r2(depotage) : null;
          row[24] = depotage > 0 ? uniq(recs.map((x) => x.bl || x.reference)) || reading?.refs || null : null;
          row[25] = depotage > 0 ? uniq(recs.map((x) => x.driver)) || null : null;
          row[26] = depotage > 0 ? r2(reception - depotage) : null;
          row[27] = reading ? r2(reading.sortie) : sortie;
          row[28] = reading?.cloture != null ? r2(reading.cloture) : null;
          row[29] = reading ? r2(reading.jauge) : null;
          row[30] = reading?.ecart != null ? r2(reading.ecart) : null;
        }
        rows.push(row);
      }
      span(start, rows.length - 1, [5, 7, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30]);
    }
    const fuel = product === "super" || product === "gasoil" ? (product as Fuel) : null;
    const pu = fuel ? day.prices[fuel] : 0;
    const montant = r2(productOut * pu);
    rows[productStart][8] = pu || null;
    rows[productStart][9] = montant;
    span(productStart, rows.length - 1, [8, 9]);
    if (fuel) liters[fuel] += r2(productOut);
    amount += montant;
  }

  const s = day.sales;
  const total = r2(s.venteGlobale ?? amount);
  const venteReelle = r2(total - s.autoconso - s.bonsClients - s.tickets - s.cartes);
  const salesCols = (row: Cell[]) => {
    row[10] = s.autoconso || null; row[11] = s.bonsClients || null; row[12] = s.tickets || null; row[13] = s.cartes || null;
    row[14] = venteReelle; row[15] = s.momo || null;
    row[16] = s.aVerser != null ? r2(s.aVerser) : r2(venteReelle - s.momo);
    row[17] = s.banque || null;
    row[18] = s.ecart != null ? r2(s.ecart) : null;
    row[19] = s.banqueNom || null; row[20] = s.bv || null;
  };
  if (!rows.length) rows.push(Array(COLS).fill(null));
  salesCols(rows[0]);
  span(0, rows.length - 1, [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  const totalRow: Cell[] = Array(COLS).fill(null);
  totalRow[1] = totalLabel; totalRow[9] = total;
  salesCols(totalRow);
  rows.push(totalRow);
  rows[0][0] = dayDate(day.date);
  span(0, rows.length - 1, [0]);

  return { rows, merges, liters, amount: total, pistols };
}
