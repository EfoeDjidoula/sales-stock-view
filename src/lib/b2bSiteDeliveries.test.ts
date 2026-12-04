import { describe, it, expect } from "vitest";
import { b2bSiteRows } from "./b2bSiteDeliveries";

const trips = [{ id: "t1", status: "unloading" }, { id: "t2", status: "in_transit" }, { id: "t3", status: "cancelled" }];
const loads = [
  { id: "a", trip_id: "t1", destination_type: "client", client_id: "c1", qty_litres: 5000 },
  { id: "b", trip_id: "t1", destination_type: "client", client_id: "c1", qty_litres: 4000 },
  { id: "s", trip_id: "t1", destination_type: "station", station_id: "st", qty_litres: 3000 },
  { id: "c", trip_id: "t2", destination_type: "client", client_id: "c2", qty_litres: 6000 },
  { id: "x", trip_id: "t3", destination_type: "client", client_id: "c3", qty_litres: 1000 },
];
describe("livraisons sites B2B", () => {
  it("regroupe par site, ignore stations et transports annulés", () => {
    const r = b2bSiteRows(loads, [], trips);
    expect(r).toHaveLength(2);
    expect(r.find((x) => x.client_id === "c1")).toMatchObject({ planned: 9000, pending: 2, canConfirm: true });
  });
  it("confirmable seulement camion sur site", () => {
    expect(b2bSiteRows(loads, [], trips).find((x) => x.client_id === "c2")?.canConfirm).toBe(false);
  });
  it("écart = livré − prévu une fois tous les compartiments confirmés", () => {
    const r = b2bSiteRows(loads, [{ load_id: "a", qty_delivered: 4950, delivered_at: "2026-12-03" }, { load_id: "b", qty_delivered: 4000, delivered_at: "2026-12-03" }], trips);
    expect(r.find((x) => x.client_id === "c1")).toMatchObject({ delivered: 8950, variance: -50, canConfirm: false });
  });
});
