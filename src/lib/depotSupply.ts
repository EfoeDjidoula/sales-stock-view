/** Approvisionnement dépôt : calculs purs pro-forma / bon de commande (miroir des règles serveur). */
export type PaymentStatus = "non_paye" | "pret_credit" | "paiement_direct";
export interface LineInput { qty_litres: number; unit_price: number; tax_rate: number; tsupp_per_l?: number; rcs_per_l?: number; sts_per_l?: number }
export interface LineAmounts { amount_ht: number; tax_amount: number; amount_ttc: number }
export interface LineBreakdown extends LineAmounts { base: number; tsupp: number; rcs: number; sts: number; vat: number }

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Miroir du trigger depot_proforma_line_breakdown : HT [B] = base + TSUPP ; TVA = B × taux (arrondie au franc) ; TTC = B + RCS + STS + TVA. */
export function lineBreakdown(l: LineInput): LineBreakdown {
  const q = l.qty_litres || 0; const base = r2(q * (l.unit_price || 0));
  const ts = l.tsupp_per_l || 0, rc = l.rcs_per_l || 0, sc = l.sts_per_l || 0;
  if (!ts && !rc && !sc) {
    const vat = r2((base * (l.tax_rate || 0)) / 100);
    return { base, tsupp: 0, rcs: 0, sts: 0, vat, amount_ht: base, tax_amount: vat, amount_ttc: r2(base + vat) };
  }
  const tsupp = r2(q * ts), rcs = r2(q * rc), sts = r2(q * sc);
  const ht = r2(base + tsupp); const vat = Math.round((ht * (l.tax_rate || 0)) / 100);
  return { base, tsupp, rcs, sts, vat, amount_ht: ht, tax_amount: r2(rcs + sts + vat), amount_ttc: r2(ht + rcs + sts + vat) };
}

export function lineAmounts(l: LineInput): LineAmounts {
  const b = lineBreakdown(l); return { amount_ht: b.amount_ht, tax_amount: b.tax_amount, amount_ttc: b.amount_ttc };
}

export function proformaTotals(lines: LineInput[]): LineBreakdown {
  return lines.map(lineBreakdown).reduce(
    (a, x) => ({ base: r2(a.base + x.base), tsupp: r2(a.tsupp + x.tsupp), rcs: r2(a.rcs + x.rcs), sts: r2(a.sts + x.sts), vat: r2(a.vat + x.vat), amount_ht: r2(a.amount_ht + x.amount_ht), tax_amount: r2(a.tax_amount + x.tax_amount), amount_ttc: r2(a.amount_ttc + x.amount_ttc) }),
    { base: 0, tsupp: 0, rcs: 0, sts: 0, vat: 0, amount_ht: 0, tax_amount: 0, amount_ttc: 0 },
  );
}

/** Un pro-forma seul n'autorise jamais l'enlèvement : il faut un BC payé ou à crédit. */
export function isAuthorized(status: PaymentStatus | null | undefined): boolean {
  return status === "pret_credit" || status === "paiement_direct";
}

export interface Counters { ordered: number; authorized: number; lifted: number; available: number }

export function orderCounters(lines: { qty_litres: number; qty_lifted?: number }[], status: PaymentStatus | null | undefined): Counters {
  const ordered = lines.reduce((s, l) => s + (l.qty_litres || 0), 0);
  const lifted = lines.reduce((s, l) => s + (l.qty_lifted || 0), 0);
  const authorized = isAuthorized(status) ? ordered : 0;
  return { ordered, authorized, lifted, available: Math.max(0, authorized - lifted) };
}

export function sumCounters(list: Counters[]): Counters {
  return list.reduce((a, c) => ({ ordered: a.ordered + c.ordered, authorized: a.authorized + c.authorized, lifted: a.lifted + c.lifted, available: a.available + c.available }), { ordered: 0, authorized: 0, lifted: 0, available: 0 });
}

/* ---------- Bons d'enlèvement (miroir de depot_supply_action create_lifting) ---------- */
export type LiftingStatus = "established" | "signed" | "cancelled";
export interface PoLine { id: string; product_id: string; qty_litres: number; qty_lifted?: number }
export interface ReservedLine { proforma_line_id: string | null; qty_litres: number; status: LiftingStatus; product_id?: string; depot_id?: string | null }
export interface InitialStock { depot_id: string | null; product_id: string; quantity: number }

/** Stock initial validé du dépôt encore libre = initial − lignes BE puisées dans l'initial (établis ou signés). Miroir de depot_supply_action. */
export function initialFree(initial: InitialStock[], depotId: string, liftings: ReservedLine[] = []): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of initial) if (m.depot_id === depotId) out[m.product_id] = (out[m.product_id] ?? 0) + (Number(m.quantity) || 0);
  for (const l of liftings) if (l.proforma_line_id == null && l.depot_id === depotId && l.product_id && l.status !== "cancelled" && l.product_id in out) out[l.product_id] -= l.qty_litres || 0;
  for (const k of Object.keys(out)) out[k] = Math.max(0, out[k]);
  return out;
}

/** Solde disponible par produit = autorisé − déjà enlevé (BE signés) − réservé (BE établis non signés). */
export function productBalances(lines: PoLine[], status: PaymentStatus | null | undefined, liftings: ReservedLine[] = []): Record<string, number> {
  const out: Record<string, number> = {};
  for (const l of lines) {
    const reserved = liftings.filter((x) => x.proforma_line_id === l.id && x.status === "established").reduce((s, x) => s + (x.qty_litres || 0), 0);
    const free = isAuthorized(status) ? (l.qty_litres || 0) - (l.qty_lifted || 0) - reserved : 0;
    out[l.product_id] = (out[l.product_id] ?? 0) + Math.max(0, free);
  }
  return out;
}

export function planByProduct(plan: { product_id: string; qty_litres: number | string }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of plan) if (p.product_id) out[p.product_id] = (out[p.product_id] ?? 0) + (Number(p.qty_litres) || 0);
  return out;
}

/** Produits du plan qui dépassent le solde du BC (ou absents du BC). */
export function planExcess(plan: { product_id: string; qty_litres: number | string }[], balances: Record<string, number>) {
  return Object.entries(planByProduct(plan))
    .filter(([pid, q]) => q > (balances[pid] ?? 0))
    .map(([product_id, requested]) => ({ product_id, requested, available: balances[product_id] ?? 0 }));
}

/** Compteurs ventilés par produit (aucun cumul entre Super, Gasoil, etc.). */
export function productCounters(
  orders: { lines: { product_id: string; product_name?: string; qty_litres: number; qty_lifted?: number }[]; status: PaymentStatus | null | undefined }[],
): (Counters & { product_id: string; product_name: string })[] {
  const out = new Map<string, Counters & { product_id: string; product_name: string }>();
  for (const o of orders) for (const l of o.lines) {
    const c = out.get(l.product_id) ?? { product_id: l.product_id, product_name: l.product_name ?? "—", ordered: 0, authorized: 0, lifted: 0, available: 0 };
    const x = orderCounters([l], o.status);
    c.ordered += x.ordered; c.authorized += x.authorized; c.lifted += x.lifted; c.available += x.available;
    out.set(l.product_id, c);
  }
  return [...out.values()].sort((a, b) => a.product_name.localeCompare(b.product_name));
}

/** Un BC est modifiable/supprimable tant qu'aucun bon d'enlèvement n'y est rattaché et rien n'est enlevé. */
export function isEditableOrder(liftingCount: number, lines: { qty_lifted?: number }[]): boolean {
  return liftingCount === 0 && lines.every((l) => !(l.qty_lifted || 0));
}

/** Stock disponible au dépôt par produit = BC payés/crédit du dépôt − enlevé (BE signés) − réservé (BE établis). Aucun BC précis n'est requis. */
export function depotBalances(
  orders: { depot_id: string | null | undefined; status: PaymentStatus | null | undefined; lines: PoLine[] }[],
  depotId: string | null | undefined,
  liftings: ReservedLine[] = [],
  initial: InitialStock[] = [],
): Record<string, number> {
  const out: Record<string, number> = depotId ? initialFree(initial, depotId, liftings) : {};
  if (!depotId) return out;
  for (const o of orders) {
    if (o.depot_id !== depotId) continue;
    const b = productBalances(o.lines, o.status, liftings);
    for (const [pid, q] of Object.entries(b)) out[pid] = (out[pid] ?? 0) + q;
  }
  return out;
}

/** Per-litre TSUPP/RCS/STS read from a price structure's elements for a product name (Super / Gasoil). */
export function structureTaxes(elements: { label: string; super: number; gasoil: number }[] | null | undefined, productName: string) {
  const n = (productName || "").toLowerCase();
  const col = /gasoil|gazole|ago|diesel/.test(n) ? "gasoil" : /super|essence|pms|sans plomb/.test(n) ? "super" : null;
  if (!col || !elements?.length) return null;
  const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  const find = (re: RegExp) => { const e = elements.find((x) => re.test(norm(x.label))); return e ? Number(e[col]) || 0 : null; };
  const tsupp = find(/TSUPP|TAXE SPECIFIQUE UNIQUE/), rcs = find(/\bRCS\b|REGULATION/), sts = find(/\bSTS\b|STOCK DE SECURITE/);
  if (tsupp === null && rcs === null && sts === null) return null;
  return { tsupp, rcs, sts };
}
