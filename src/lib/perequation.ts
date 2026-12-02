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
