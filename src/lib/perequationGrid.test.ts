import { describe, it, expect } from "vitest";
import { parseGridRows } from "./perequationGrid";

const grid = [["N°", "Localité", "Distance (km)", "Tarif (F/L)", "Zone"], [1, "Abomey-Calavi", 18, 4, "Z01"], [2, "Parakou", 415, 21, "Z15"], [3, "Parakou", 415, 22, "Z16"]];
const stations = [{ id: "a", name: "AKASSATO", currentLocality: null }, { id: "p", name: "PARAKOU", currentLocality: "Parakou" }, { id: "x", name: "XYZ", currentLocality: null }];

describe("parseGridRows", () => {
  it("reads localities, ignores duplicates and maps stations", () => {
    const r = parseGridRows(grid, [["Station", "Localisation actuelle", "Localité retenue (grille)"], ["AKASSATO", "", "abomey calavi"]], stations);
    expect(r.grid).toHaveLength(2);
    expect(r.warnings[0]).toContain("double");
    expect(r.stations.find((s) => s.station_id === "a")).toMatchObject({ locality: "Abomey-Calavi", found: true, rate: 4 });
    expect(r.stations.find((s) => s.station_id === "p")).toMatchObject({ rate: 21, found: true });
    expect(r.stations.find((s) => s.station_id === "x")).toMatchObject({ locality: null, found: false });
  });
  it("flags a station locality absent from the grid", () => {
    const r = parseGridRows(grid, [["Station", "Localité retenue"], ["XYZ", "Nulle part"]], stations);
    expect(r.stations.find((s) => s.station_id === "x")).toMatchObject({ locality: "Nulle part", found: false });
  });
});
