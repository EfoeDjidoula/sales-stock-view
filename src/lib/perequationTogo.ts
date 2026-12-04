/** Péréquation transport Togo (fiche de déclaration MKTRS).
 *  C = A × B (transport réel supporté), D = A × E (différentiel collecté), F = D − C (solde net). */
export interface TogoRow {
  id: string;
  delivery_date: string;
  be_number: string | null;
  bl_number: string | null;
  truck: string | null;
  destination_type: "station" | "client";
  site: string | null;
  locality: string | null;
  zone_id: string | null;
  zone: string | null;
  gps_lat: number | null;
  gps_lng: number | null;
  product: "super" | "gasoil";
  quantity: number;
  transport_rate: number | null;
  collected_rate: number | null;
}

export interface TogoLine extends TogoRow {
  supported: number | null; // C
  collected: number | null; // D
  net: number | null; // F
}

const r = (v: number) => Math.round(v);

export const togoLine = (row: TogoRow): TogoLine => {
  const a = Math.max(0, Number(row.quantity) || 0);
  const b = row.transport_rate == null ? null : Number(row.transport_rate);
  const e = row.collected_rate == null ? null : Number(row.collected_rate);
  const supported = b == null ? null : r(a * b);
  const collected = e == null ? null : r(a * e);
  return { ...row, quantity: a, supported, collected, net: supported == null || collected == null ? null : collected - supported };
};

export const togoMissing = (lines: TogoLine[]) => ({
  zone: lines.filter((l) => !l.zone_id).length,
  rate: lines.filter((l) => l.zone_id && l.transport_rate == null).length,
  collected: lines.filter((l) => l.collected_rate == null).length,
  gps: lines.filter((l) => l.gps_lat == null || l.gps_lng == null).length,
});

export interface TogoTotals { litres: number; supported: number; collected: number; net: number }

export const togoTotals = (lines: TogoLine[]): TogoTotals =>
  lines.reduce((t, l) => ({
    litres: t.litres + l.quantity,
    supported: t.supported + (l.supported ?? 0),
    collected: t.collected + (l.collected ?? 0),
    net: t.net + (l.net ?? 0),
  }), { litres: 0, supported: 0, collected: 0, net: 0 });

export const togoZoneSummary = (lines: TogoLine[]) => {
  const map = new Map<string, TogoTotals & { zone: string; rate: number | null }>();
  for (const l of lines) {
    const key = `${l.zone ?? "—"}|${l.transport_rate ?? ""}`;
    const cur = map.get(key) ?? { zone: l.zone ?? "Sans zone", rate: l.transport_rate, litres: 0, supported: 0, collected: 0, net: 0 };
    const t = togoTotals([l]);
    map.set(key, { ...cur, litres: cur.litres + t.litres, supported: cur.supported + t.supported, collected: cur.collected + t.collected, net: cur.net + t.net });
  }
  return [...map.values()].sort((a, b) => a.zone.localeCompare(b.zone));
};

export const gpsText = (lat: number | null, lng: number | null) => lat == null || lng == null ? "" : `${lat}, ${lng}`;
