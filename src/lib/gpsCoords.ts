/** Coordonnées GPS d'une station ou d'un site client (degrés décimaux), lues par le contrôle de périmètre mobile. */
export interface GpsParse {
  ok: boolean;
  lat: number | null;
  lng: number | null;
  error?: string;
}

const toNumber = (text: string): number | null => {
  const t = text.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^[+-]?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
};

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Les deux champs vides = pas de coordonnées ; sinon les deux sont exigés et bornés. */
export function parseGps(latText: string, lngText: string): GpsParse {
  const a = (latText ?? "").trim();
  const b = (lngText ?? "").trim();
  if (!a && !b) return { ok: true, lat: null, lng: null };
  if (!a || !b) return { ok: false, lat: null, lng: null, error: "Renseignez la latitude et la longitude, ou laissez les deux vides." };
  const lat = toNumber(a);
  const lng = toNumber(b);
  if (lat == null || lng == null) return { ok: false, lat: null, lng: null, error: "Coordonnées GPS invalides : utilisez des degrés décimaux, par exemple 6.365400 et 2.418300." };
  if (lat < -90 || lat > 90) return { ok: false, lat: null, lng: null, error: "La latitude doit être comprise entre -90 et 90." };
  if (lng < -180 || lng > 180) return { ok: false, lat: null, lng: null, error: "La longitude doit être comprise entre -180 et 180." };
  return { ok: true, lat: round6(lat), lng: round6(lng) };
}

export const gpsFieldText = (v: number | string | null | undefined) => (v == null || v === "" ? "" : String(v));
