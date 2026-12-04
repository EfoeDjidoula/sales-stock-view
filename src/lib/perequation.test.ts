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
    const sup = s.find((x) => x.product_type === "super");
    expect(sup?.litres).toBe(10000);
    expect(sup?.amount).toBe(20000);
    expect(s.find((x) => x.product_type === "gasoil")?.amount).toBe(15000);
  });
  it("signale les lignes sans zone ou sans taux", () => {
    expect(missingSetup([l(null, "super", 100, 0), l("z1", "super", 100, 0), l("z1", "super", 100, 2)])).toHaveLength(2);
  });
});

import { collectedRate, peqDifferential } from "./perequation";
describe("différentiel transport", () => {
  it("négatif (à notre avantage) pour Parakou (21 F/L vs 7 collectés)", () => {
    expect(peqDifferential(9000, 21, 7)).toEqual({ provision: 189000, collected: 63000, differential: -126000 });
  });
  it("positif (à reverser) pour Cotonou (4 F/L vs 7 collectés)", () => {
    expect(peqDifferential(9000, 4, 7).differential).toBe(27000);
  });
  it("lit la péréquation de la structure en vigueur à la date", () => {
    const st = [
      { effective_date: "2026-10-20", elements: [{ label: "PEREQUATION TRANSPORT", super: 7, gasoil: 7 }, { label: "CAISSE DE PEREQUATION TRANSPORT", super: 0, gasoil: 0 }] },
      { effective_date: "2026-01-01", elements: [{ label: "PEREQUATION TRANSPORT", super: 5, gasoil: 6 }] },
    ];
    expect(collectedRate(st, "2026-11-28", "super")).toBe(7);
    expect(collectedRate(st, "2026-05-01", "gasoil")).toBe(6);
  });
});

 describe("données manquantes du bordereau", () => {
  it("ne transforme pas une structure absente en collecte nulle", () => {
    expect(collectedRate([], "2026-11-28", "super")).toBeNull();
    expect(peqDifferential(9000, 4, null)).toEqual({ provision: 36000, collected: null, differential: null });
  });
  it("conserve un taux zéro explicitement configuré", () => {
    expect(collectedRate([{ effective_date: "2026-01-01", elements: [{ label: "PEREQUATION TRANSPORT", super: 0, gasoil: 7 }] }], "2026-11-28", "super")).toBe(0);
    expect(peqDifferential(1000, 7, 7).differential).toBe(0);
  });
});

import { claimTotals, claimNextAction, claimCanSettle, claimCanCancel } from "./perequation";
describe("réclamation péréquation", () => {
  const calc = (l: { quantity_liters: number }) => peqDifferential(l.quantity_liters, 21, 7);
  it("ne reprend que les lignes à recouvrer", () => {
    const t = claimTotals([{ id: "a", status: "pending", quantity_liters: 1000 }, { id: "b", status: "claimed", quantity_liters: 5000 }, { id: "c", status: "received", quantity_liters: 2000 }], calc as never);
    expect(t).toEqual({ ids: ["a"], volume: 1000, provision: 21000, collected: 7000, differential: -14000 });
  });
  it("refuse une ligne sans taux collecté", () => {
    expect(claimTotals([{ id: "a", status: "pending", quantity_liters: 1000 }], (() => peqDifferential(1000, 21, null)) as never)).toBeNull();
  });
  it("suit l'ordre préparée → déposée → validée → mandatée → soldée", () => {
    expect(claimNextAction("prepared")?.action).toBe("submit");
    expect(claimNextAction("submitted")?.action).toBe("validate");
    expect(claimNextAction("validated")?.action).toBe("mandate");
    expect(claimNextAction("mandated")).toBeNull();
    expect(claimCanSettle("submitted")).toBe(false);
    expect(claimCanSettle("mandated")).toBe(true);
    expect(claimCanCancel("settled")).toBe(false);
  });
});

import { claimZoneSummary } from "./perequation";
describe("dossier de réclamation", () => {
  it("différentiel par zone = collectée − provision", () => {
    const s = claimZoneSummary([
      { zone_id: "z18", product_type: "gasoil", quantity_liters: 10000, rate_per_liter: 18, collected_rate: 7 },
      { zone_id: "z18", product_type: "gasoil", quantity_liters: 5000, rate_per_liter: 18, collected_rate: 7 },
      { zone_id: "z04", product_type: "super", quantity_liters: 10000, rate_per_liter: 4, collected_rate: 7 },
    ]);
    expect(s.find((x) => x.zone_id === "z18")).toMatchObject({ count: 2, litres: 15000, provision: 270000, collected: 105000, differential: -165000 });
    expect(s.find((x) => x.zone_id === "z04")?.differential).toBe(30000);
  });
});
