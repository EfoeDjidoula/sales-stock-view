export interface CorrectionLine {
  id: string; compartment_id: string | null; product_id: string; qty_litres: number;
  destination_type: "station" | "client"; station_id: string | null; client_id: string | null; stop_order: number;
  customer_order_line_id?: string | null;
}
export const correctionAllowed = (status: string, tripStatus: string) => status === "signed" && ["planned", "loading", "loaded", "in_transit", "arrived", "unloading"].includes(tripStatus);
export function sameCorrectionLine(a: CorrectionLine, b: CorrectionLine) {
  return a.id === b.id && a.compartment_id === b.compartment_id && a.product_id === b.product_id && Number(a.qty_litres) === Number(b.qty_litres) && a.destination_type === b.destination_type && a.station_id === b.station_id && a.client_id === b.client_id && Number(a.stop_order) === Number(b.stop_order) && (a.customer_order_line_id ?? null) === (b.customer_order_line_id ?? null);
}
export function patchCorrectionLine(line: CorrectionLine, patch: Partial<CorrectionLine>): CorrectionLine {
  const identityChanged = (patch.product_id !== undefined && patch.product_id !== line.product_id) || (patch.client_id !== undefined && patch.client_id !== line.client_id) || (patch.destination_type !== undefined && patch.destination_type !== line.destination_type);
  const next = { ...line, ...patch };
  return { ...next, customer_order_line_id: next.destination_type === "station" || identityChanged ? null : next.customer_order_line_id };
}
export function correctionError(original: CorrectionLine[], next: CorrectionLine[], locked: Set<string>, capacities: Map<string, number>) {
  if (!next.length || next.length !== original.length || new Set(next.map(l => l.id)).size !== next.length) return "Tous les compartiments sont requis, sans doublon.";
  const totals = (lines: CorrectionLine[]) => lines.reduce((m, l) => { m.set(l.product_id, (m.get(l.product_id) ?? 0) + Number(l.qty_litres)); return m; }, new Map<string, number>());
  for (const l of next) {
    const old = original.find(o => o.id === l.id);
    if (!old || old.compartment_id !== l.compartment_id) return "Identité du compartiment non modifiable.";
    if (locked.has(l.id) && !sameCorrectionLine(old, l)) return "Un compartiment déjà réceptionné ne peut pas être modifié.";
    if (!l.product_id || !Number.isFinite(l.qty_litres) || l.qty_litres <= 0 || !Number.isInteger(l.stop_order) || l.stop_order <= 0) return "Quantité, produit ou ordre invalide.";
    if (l.compartment_id && l.qty_litres > (capacities.get(l.compartment_id) ?? 0)) return "Capacité du compartiment dépassée.";
    if (l.destination_type === "station" ? !l.station_id : !l.client_id) return "Site de destination obligatoire.";
  }
  const before = totals(original), after = totals(next);
  if ([...new Set([...before.keys(), ...after.keys()])].some(p => before.get(p) !== after.get(p))) return "Le total enlevé doit rester identique pour chaque produit.";
  if (next.every(l => original.some(o => sameCorrectionLine(o, l)))) return "Aucune modification.";
  return null;
}
