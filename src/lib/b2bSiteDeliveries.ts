// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

/** One row per B2B site of a trip: planned vs confirmed litres; confirmable only when the truck is on site and a compartment is still open. */
export function b2bSiteRows(loads: Row[], deliveries: Row[], trips: Row[]) {
  const map = new Map<string, Row>();
  type Out = Row & { variance: number | null; canConfirm: boolean };
  for (const l of loads.filter((x) => x.destination_type === "client" && x.client_id)) {
    const trip = trips.find((t) => t.id === l.trip_id);
    if (!trip || trip.status === "cancelled") continue;
    const key = `${l.trip_id}:${l.client_id}`;
    const r = map.get(key) ?? { key, trip, client_id: l.client_id, loads: [], planned: 0, delivered: 0, pending: 0, last: null as string | null };
    const dl = deliveries.filter((d) => d.load_id === l.id);
    r.loads.push(l); r.planned += Number(l.qty_litres);
    if (dl.length) { r.delivered += dl.reduce((s, d) => s + Number(d.qty_delivered), 0); const m = dl.map((d) => d.delivered_at).sort().pop(); if (!r.last || m > r.last) r.last = m; }
    else r.pending++;
    map.set(key, r);
  }
  return [...map.values()].map((r): Out => ({ ...r, variance: r.pending ? null : r.delivered - r.planned, canConfirm: r.pending > 0 && ["arrived", "unloading"].includes(r.trip.status) }))
    .sort((a, b) => (b.pending ? 1 : 0) - (a.pending ? 1 : 0) || String(b.last ?? b.trip.created_at ?? "").localeCompare(String(a.last ?? a.trip.created_at ?? "")));
}
