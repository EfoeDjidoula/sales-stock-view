import { describe, expect, it } from "vitest";
import { parseGps } from "./gpsCoords";

describe("parseGps", () => {
  it("accepte une fiche sans coordonnées", () => {
    expect(parseGps("", " ")).toEqual({ ok: true, lat: null, lng: null });
  });
  it("lit les degrés décimaux, virgule comprise, à 6 décimales", () => {
    expect(parseGps("9,3372041", " 2.6303 ")).toEqual({ ok: true, lat: 9.337204, lng: 2.6303 });
  });
  it("refuse une seule coordonnée", () => {
    expect(parseGps("6.36", "").ok).toBe(false);
    expect(parseGps("", "2.41").ok).toBe(false);
  });
  it("refuse le texte et les valeurs hors bornes", () => {
    expect(parseGps("6°21'N", "2.41").ok).toBe(false);
    expect(parseGps("90.1", "2.41").ok).toBe(false);
    expect(parseGps("6.36", "-180.5").ok).toBe(false);
  });
});
