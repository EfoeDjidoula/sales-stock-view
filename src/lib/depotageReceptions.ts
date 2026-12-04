type Row = Record<string, any>;

/** Read every page rather than silently truncating the reception register. */
export async function receptionPages(fetchPage: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: unknown }>) {
  const rows: Row[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await fetchPage(from, from + 499);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < 500) return rows;
  }
}

/** A compartment reception replaces its aggregate supply receipt, never the other compartments. */
export function depotageReceptions(supplies: Row[], discharges: Row[], notes: Row[], products: Row[], stationIds: Set<string> | null) {
  const represented = new Set(discharges.map((d) => d.logistics_trips?.supply_request_id).filter(Boolean));
  const rows: Row[] = supplies.filter((s) => !represented.has(s.id)).map((s) => ({ ...s, canReverse: true, kind: "supply" }));
  for (const d of discharges) {
    const trip = d.logistics_trips;
    const bl = notes.find((n) => n.trip_id === d.trip_id && n.station_id === d.station_id);
    rows.push({
      ...d, canReverse: true, kind: "discharge",
      received_at: d.discharge_date ? `${d.discharge_date}T12:00:00` : d.created_at,
      reference: bl?.snapshot?.be ?? trip?.reference ?? "—",
      bl_number: bl?.number ?? "—",
      vehicle_registration: bl?.snapshot?.truck ?? trip?.logistics_vehicles?.registration,
      driver_name: bl?.snapshot?.driver ?? trip?.logistics_drivers?.full_name,
      petroleum_products: products.find((p) => p.id === d.product_id),
      qty_loaded: d.qty_bl, qty_received: d.qty_measured,
    });
  }
  return rows.filter((r) => !stationIds || stationIds.has(r.station_id))
    .sort((a, b) => (b.received_at ?? "").localeCompare(a.received_at ?? ""));
}