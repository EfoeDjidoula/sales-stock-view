import { describe, it, expect } from "vitest";
import { togoLine, togoTotals, togoMissing, type TogoRow } from "./perequationTogo";

const row = (q: number, b: number | null, e: number | null = 15): TogoRow => ({
  id: "x", delivery_date: "2026-10-01", be_number: "BE", bl_number: "BL", truck: "TG", destination_type: "station",
  site: "S", locality: "Lomé", zone_id: b == null ? null : "z", zone: "Zone 01", gps_lat: 6.1, gps_lng: 1.2,
  product: "gasoil", quantity: q, transport_rate: b, collected_rate: e,
});

describe("péréquation Togo", () => {
  it("C = A × B, D = A × E, F = D − C", () => {
    const l = togoLine(row(10000, 2.51));
    expect(l.supported).toBe(25100);
    expect(l.collected).toBe(150000);
    expect(l.net).toBe(124900);
  });
  it("zone éloignée : solde négatif (créance)", () => {
    expect(togoLine(row(10000, 64.3)).net).toBe(-493000);
  });
  it("taux inconnu : montants inconnus, signalés", () => {
    const l = togoLine(row(5000, null));
    expect(l.supported).toBeNull();
    expect(l.net).toBeNull();
    expect(togoMissing([l]).zone).toBe(1);
  });
  it("totaux", () => {
    const t = togoTotals([togoLine(row(10000, 2.51)), togoLine(row(10000, 64.3))]);
    expect(t).toEqual({ litres: 20000, supported: 668100, collected: 300000, net: -368100 });
  });
});
