/** Fiche globale par produit : stock dépôt début de journée + achats (BC payés/crédit) − enlevés (BE) ventilés par station = fin de journée.
 * Aucune vente pistolet, aucun transit ni dépotage (choix métier). */
export interface GsPurchase { date: string; number: string; proforma: string; depot: string; qty: number }
export interface GsLifting { date: string; number: string; truck: string; driver: string; qty: number; stations: { name: string; qty: number }[] }
export interface GsDay { date: string; opening: number; purchases: GsPurchase[]; liftings: GsLifting[]; inQty: number; outQty: number; closing: number; byStation: Record<string, number> }

export function buildGlobalSheet(purchases: GsPurchase[], liftings: GsLifting[], from: string, to: string): GsDay[] {
  let stock = purchases.filter((p) => p.date < from).reduce((s, p) => s + p.qty, 0)
    - liftings.filter((l) => l.date < from).reduce((s, l) => s + l.qty, 0);
  const days: GsDay[] = [];
  for (let d = new Date(from + "T00:00:00Z"); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) {
    const date = d.toISOString().slice(0, 10);
    const ps = purchases.filter((p) => p.date === date);
    const ls = liftings.filter((l) => l.date === date);
    const inQty = ps.reduce((s, p) => s + p.qty, 0);
    const outQty = ls.reduce((s, l) => s + l.qty, 0);
    const byStation: Record<string, number> = {};
    ls.forEach((l) => l.stations.forEach((s) => { byStation[s.name] = (byStation[s.name] ?? 0) + s.qty; }));
    days.push({ date, opening: stock, purchases: ps, liftings: ls, inQty, outQty, closing: stock + inQty - outQty, byStation });
    stock += inQty - outQty;
  }
  return days;
}

/** Ventilation station d'un BE : chargements du voyage pour ce produit ; le reste non affecté est « Non ventilé ». */
export function splitByStation(total: number, loads: { name: string; qty: number }[]): { name: string; qty: number }[] {
  const m = new Map<string, number>();
  loads.forEach((l) => m.set(l.name, (m.get(l.name) ?? 0) + l.qty));
  const out = [...m].map(([name, qty]) => ({ name, qty }));
  const rest = total - out.reduce((s, x) => s + x.qty, 0);
  if (rest > 0) out.push({ name: "Non ventilé", qty: rest });
  return out;
}

/** Stock réel disponible du dépôt à ce jour = stocks initiaux + achats autorisés − enlèvements (toutes dates). */
export function depotAvailable(purchases: GsPurchase[], liftings: GsLifting[]): number {
  return purchases.reduce((s, p) => s + p.qty, 0) - liftings.reduce((s, l) => s + l.qty, 0);
}

export interface DepotLedgerMovement {
  product_id: string; depot_id: string; movement_type: string; quantity: number;
  movement_date: string; reference?: string; source_kind?: string; source_id?: string;
}
/** Both depot sheets consume the immutable ledger; drafts and physical inventories do not change quantities. */
export function depotLedgerInputs(movements: DepotLedgerMovement[], product: string, depot: string,
  depotName: (id: string) => string,
  liftingInfo: (id?: string) => { truck: string; driver: string; stations: {name: string; qty: number}[] }) {
  const purchases: GsPurchase[] = []; const liftings: GsLifting[] = [];
  for (const m of movements) {
    if (m.product_id !== product || (depot !== 'all' && m.depot_id !== depot)) continue;
    const qty = Number(m.quantity); const date = m.movement_date.slice(0,10);
    if (['initial','entry','transfer_in','adjustment_in'].includes(m.movement_type)) {
      purchases.push({ date, number: m.reference || (m.movement_type === 'initial' ? 'Stock initial' : 'Entrée'), proforma: '', depot: depotName(m.depot_id), qty });
    } else if (['exit','sale','transfer_out','adjustment_out'].includes(m.movement_type)) {
      const info = liftingInfo(m.source_kind === 'depot_lifting' ? m.source_id : undefined);
      liftings.push({ date, number: m.reference || 'Sortie', qty, ...info, stations: splitByStation(qty, info.stations) });
    }
  }
  return {purchases,liftings};
}
