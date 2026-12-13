import { describe, it, expect } from "vitest";
import { pendingDischarges, dischargeVariance, validGauges, stationInReceptionScope, expectedReceptionTrip } from "./discharges";

describe("dépotage par compartiment", () => {
  const loads = [
    { id: "a", destination_type: "station", station_id: "s", product_id: "p", qty_litres: 10000 },
    { id: "b", destination_type: "client", station_id: null, product_id: "p", qty_litres: 5000 },
    { id: "c", destination_type: "station", station_id: "s", product_id: "p", qty_litres: 8000 },
    { id: "d", destination_type: "station", station_id: "s", product_id: "p", qty_litres: 8000 },
  ];
  it("ne propose que les compartiments station confirmés et non dépotés", () => {
    expect(pendingDischarges(loads, new Set(["a", "b", "c"]), new Set(["c"])).map((l) => l.id)).toEqual(["a"]);
  });
  it("écart = jaugé − BL", () => {
    expect(dischargeVariance(10000, 2000, 11950)).toEqual({ measured: 9950, variance: -50, pct: -0.5 });
  });
  it("refuse jauge après < avant ou au-delà de la capacité", () => {
    expect(validGauges(500, 400)).toBe(false);
    expect(validGauges(0, 30001, 30000)).toBe(false);
    expect(validGauges(0, 30000, 30000)).toBe(true);
  });
});

describe("espace réception gérant",()=>{
 it("ne révèle aucune station pendant le chargement des affectations",()=>{expect(stationInReceptionScope(undefined,"s")).toBe(false);});
 it("ne montre que les stations affectées",()=>{expect(stationInReceptionScope(new Set(["s"]),"s")).toBe(true);expect(stationInReceptionScope(new Set(["s"]),"autre")).toBe(false);});
 it("conserve la vue réseau aux comptes sans affectation",()=>{expect(stationInReceptionScope(null,"s")).toBe(true);});
 it("montre un chargement programmé après signature sans autoriser la réception",()=>{expect(expectedReceptionTrip("planned",true)).toBe(true);expect(expectedReceptionTrip("planned",false)).toBe(false);expect(expectedReceptionTrip("in_transit",true)).toBe(true);expect(expectedReceptionTrip("cancelled",true)).toBe(false);expect(pendingDischarges([{id:"l",destination_type:"station",station_id:"s",product_id:"p",qty_litres:1000}],new Set(),new Set())).toEqual([]);});
});
