import { describe, it, expect } from "vitest";
import { peqAmount, summarizeBordereau, missingSetup } from "./perequation";

const l = (zone: string | null, p: string, q: number, r: number) => ({ station_id: "s", zone_id: zone, product_type: p, quantity_liters: q, rate_per_liter: r, total_amount: peqAmount(q, r), delivery_date: "2026-11-28" });

describe("péréquation", () => {
  it("montant = volume BL × taux", () => {
    expect(peqAmount(9000, 2)).toBe(18000);
    expect(peqAmount(-5, 2)).toBe(0);
  });
  it("récapitule par zone et produit", () => {
    const s = summarizeBordereau([l("z1", "super", 9000, 2), l("z1", "super", 1000, 2), l("z1", "gasoil", 5000, 3)]);
    const sup = s.find((x) => x.product_type === "super")!;
    expect(sup.litres).toBe(10000);
    expect(sup.amount).toBe(20000);
    expect(s.find((x) => x.product_type === "gasoil")!.amount).toBe(15000);
  });
  it("signale les lignes sans zone ou sans taux", () => {
    expect(missingSetup([l(null, "super", 100, 0), l("z1", "super", 100, 0), l("z1", "super", 100, 2)])).toHaveLength(2);
  });
});
