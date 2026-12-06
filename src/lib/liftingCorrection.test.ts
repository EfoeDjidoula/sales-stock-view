import { describe, expect, it } from "vitest";
import { correctionAllowed, correctionError, type CorrectionLine } from "./liftingCorrection";
const lines: CorrectionLine[] = [1, 2].map(n => ({ id: `l${n}`, compartment_id: `c${n}`, product_id: "gasoil", qty_litres: 5000, destination_type: "station", station_id: `s${n}`, client_id: null, stop_order: n }));
const capacities = new Map([["c1", 6000], ["c2", 5000]]);
const changed = () => lines.map(l => ({ ...l, station_id: "s3" }));
describe("correction des BE signés", () => {
  it("autorise un BE signé en déchargement, pas un transport terminé", () => { expect(correctionAllowed("signed", "unloading")).toBe(true); expect(correctionAllowed("signed", "delivered")).toBe(false); expect(correctionAllowed("cancelled", "planned")).toBe(false); });
  it("réaffecte les stations sans changer les 10000 L enlevés", () => { expect(correctionError(lines, changed(), new Set(), capacities)).toBeNull(); });
  it("verrouille un compartiment réceptionné", () => { expect(correctionError(lines, changed(), new Set(["l1"]), capacities)).toBe("Un compartiment déjà réceptionné ne peut pas être modifié."); });
  it("conserve séparément les volumes Super et Gasoil", () => { const next = changed(); next[0].product_id = "super"; expect(correctionError(lines, next, new Set(), capacities)).toBe("Le total enlevé doit rester identique pour chaque produit."); });
  it("permet la redistribution 6000/4000 sans dépasser la capacité", () => { const next = changed(); next[0].qty_litres = 6000; next[1].qty_litres = 4000; expect(correctionError(lines, next, new Set(), capacities)).toBeNull(); next[0].qty_litres = 6001; expect(correctionError(lines, next, new Set(), capacities)).toBe("Capacité du compartiment dépassée."); });
  it("refuse doublons, zéro et quantité négative", () => { expect(correctionError(lines, [lines[0], lines[0]], new Set(), capacities)).not.toBeNull(); for (const qty of [0, -5]) { const next = changed(); next[0].qty_litres = qty; expect(correctionError(lines, next, new Set(), capacities)).not.toBeNull(); } });
});
