import { describe, expect, it } from "vitest";
import { depotageReceptions, receptionPages } from "./depotageReceptions";

describe("complete depotage register", () => {
  const discharge = { id: "d", station_id: "s", discharge_date: "2026-12-03", qty_bl: 9000, qty_measured: 8968, logistics_trips: { supply_request_id: "app" } };
  it("includes the December 3 reception alongside November 24 receipts", () => {
    const rows = depotageReceptions([{ id: "old", station_id: "s", received_at: "2026-11-24" }], [discharge], [], [], null);
    expect(rows.map((r) => r.id)).toEqual(["d", "old"]);
    expect(rows[0].qty_loaded).toBe(9000);
    expect(rows[0].qty_received).toBe(8968);
  });
  it("does not count the supply aggregate again and keeps every compartment", () => {
    expect(depotageReceptions([{ id: "app" }], [discharge, { ...discharge, id: "d2" }], [], [], null).map((r) => r.id)).toEqual(["d", "d2"]);
  });
  it("limits the register to assigned stations", () => {
    expect(depotageReceptions([], [discharge, { ...discharge, id: "other", station_id: "other" }], [], [], new Set(["s"])).map((r) => r.id)).toEqual(["d"]);
  });
  it("reads beyond the first 500 entries", async () => {
    const data = Array.from({ length: 1101 }, (_, id) => ({ id }));
    const rows = await receptionPages(async (from, to) => ({ data: data.slice(from, to + 1), error: null }));
    expect(rows).toHaveLength(1101);
    expect(rows[1100].id).toBe(1100);
  });
  it("does not return a partial register when a page fails", async () => {
    await expect(receptionPages(async () => ({ data: null, error: new Error("read failed") }))).rejects.toThrow("read failed");
  });
});