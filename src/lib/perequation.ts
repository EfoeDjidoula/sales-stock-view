/** Péréquation transport (Bénin) : calculs purs du bordereau de réclamation. */
export interface PeqLine {
  station_id: string;
  zone_id: string | null;
  product_type: string;
  quantity_liters: number;
  rate_per_liter: number;
  total_amount: number;
  delivery_date: string;
}

/** Montant réclamé = volume BL × taux de la zone, arrondi au franc. */
export const peqAmount = (litres: number, rate: number) => Math.round(Math.max(0, litres) * Math.max(0, rate));

export interface PeqSummary { key: string; zone_id: string | null; product_type: string; litres: number; amount: number; count: number }

/** Récapitulatif par zone et produit. */
export function summarizeBordereau(lines: PeqLine[]): PeqSummary[] {
  const m = new Map<string, PeqSummary>();
  for (const l of lines) {
    const key = `${l.zone_id ?? "-"}|${l.product_type}`;
    const s = m.get(key) ?? { key, zone_id: l.zone_id, product_type: l.product_type, litres: 0, amount: 0, count: 0 };
    s.litres += Number(l.quantity_liters) || 0;
    s.amount += Number(l.total_amount) || 0;
    s.count += 1;
    m.set(key, s);
  }
  return [...m.values()].sort((a, b) => a.key.localeCompare(b.key));
}

/** Lignes sans zone ou sans taux : à configurer avant dépôt du bordereau. */
export const missingSetup = (lines: PeqLine[]) => lines.filter((l) => !l.zone_id || !(Number(l.rate_per_liter) > 0));

export const inPeriod = (l: { delivery_date: string }, from: string, to: string) => l.delivery_date >= from && l.delivery_date <= to;

/** Taux « PEREQUATION TRANSPORT » (F/L) de la structure de prix active en vigueur à la date, par produit. */
export function collectedRate(
  structures: { effective_date: string; elements: { label: string; super: number; gasoil: number }[] | null }[],
  date: string, product: string,
): number | null {
  const s = [...structures].filter((x) => x.effective_date <= date).sort((a, b) => b.effective_date.localeCompare(a.effective_date))[0];
  const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();
  const el = s?.elements?.find((e) => /^PEREQUATION TRANSPORT/.test(norm(e.label)));
  if (!el) return null;
  const value = product === "gasoil" ? el.gasoil : el.super;
  if (value == null) return null;
  const rate = Number(value);
  return Number.isFinite(rate) && rate >= 0 ? rate : null;
}

/** Provision transport (volume × tarif zone), péréquation collectée (volume × taux structure) et différentiel = collectée − provision (positif = à reverser à la Caisse, négatif = à notre avantage). */
export function peqDifferential(litres: number, tariff: number, collected: number | null) {
  const provision = Math.round(Math.max(0, litres) * Math.max(0, tariff));
  const collectedAmount = collected === null ? null : Math.round(Math.max(0, litres) * Math.max(0, collected));
  return { provision, collected: collectedAmount, differential: collectedAmount === null ? null : collectedAmount - provision };
}

/** Étapes d'une réclamation de péréquation (miroir de perequation_claim_action). */
export type ClaimStatus = "prepared" | "submitted" | "validated" | "mandated" | "settled" | "cancelled";
export const CLAIM_LABEL: Record<ClaimStatus, string> = { prepared: "Préparée", submitted: "Déposée", validated: "Validée", mandated: "Mandatée", settled: "Soldée", cancelled: "Annulée" };
export const claimNextAction = (s: ClaimStatus): { action: "submit" | "validate" | "mandate"; label: string } | null =>
  s === "prepared" ? { action: "submit", label: "Déposer" } : s === "submitted" ? { action: "validate", label: "Valider" } : s === "validated" ? { action: "mandate", label: "Mandater" } : null;
export const claimCanSettle = (s: ClaimStatus) => s === "validated" || s === "mandated";
export const claimCanCancel = (s: ClaimStatus) => ["prepared", "submitted", "validated", "mandated"].includes(s);

/** Totaux d'une réclamation : seules les lignes « à recouvrer » au calcul complet ; null si une ligne est incomplète. */
export function claimTotals(lines: { id: string; status: string; quantity_liters: number }[], calc: (l: never) => { provision: number; collected: number | null; differential: number | null }) {
  const pending = lines.filter((l) => l.status === "pending");
  let provision = 0, collected = 0, differential = 0;
  for (const l of pending) {
    const c = calc(l as never);
    if (c.collected === null || c.differential === null) return null;
    provision += c.provision; collected += c.collected; differential += c.differential;
  }
  return { ids: pending.map((l) => l.id), volume: pending.reduce((s, l) => s + Number(l.quantity_liters), 0), provision, collected, differential };
}

/** Synthèse d'un dossier de réclamation par zone et produit : volume, provision, collectée, différentiel (collectée − provision). */
export function claimZoneSummary(lines: { zone_id: string | null; product_type: string; quantity_liters: number; rate_per_liter: number; collected_rate: number }[]) {
  const map = new Map<string, { zone_id: string | null; product_type: string; count: number; litres: number; provision: number; collected: number; differential: number }>();
  for (const l of lines) {
    const k = `${l.zone_id ?? ""}|${l.product_type}`;
    const c = peqDifferential(Number(l.quantity_liters), Number(l.rate_per_liter), l.collected_rate);
    const s = map.get(k) ?? { zone_id: l.zone_id, product_type: l.product_type, count: 0, litres: 0, provision: 0, collected: 0, differential: 0 };
    s.count++; s.litres += Number(l.quantity_liters); s.provision += c.provision; s.collected += c.collected ?? 0; s.differential += c.differential ?? 0;
    map.set(k, s);
  }
  return [...map.values()].sort((a, b) => (a.zone_id ?? "").localeCompare(b.zone_id ?? "") || a.product_type.localeCompare(b.product_type));
}
