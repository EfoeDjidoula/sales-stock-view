import { describe, expect, it } from "vitest";
import { CLOSING_ITEMS, closingBlockers, isBlockingItem, type ClosingChecklist, type ClosingSummary } from "./fiscalClosing";

const allChecked = (): ClosingChecklist => ({
  checked: Object.fromEntries(CLOSING_ITEMS.filter(isBlockingItem).map((i) => [String(i.n), true])),
  notes: {},
});
const clean = (over: Partial<ClosingSummary> = {}): ClosingSummary => ({ counts: {}, stations_without_entries: [], end_reached: true, ...over });

describe("clôture annuelle", () => {
  it("rend bloquantes les sections A, B et C (points 1 à 15, sauf le 13) et informatives D à G", () => {
    expect(CLOSING_ITEMS.filter(isBlockingItem).map((i) => i.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15]);
    expect(CLOSING_ITEMS).toHaveLength(29);
  });

  it("autorise la clôture quand tout est confirmé et sans anomalie", () => {
    expect(closingBlockers(clean(), allChecked())).toEqual([]);
  });

  it("refuse la clôture avant la fin de l'année", () => {
    expect(closingBlockers(clean({ end_reached: false }), allChecked())).toHaveLength(1);
  });

  it("bloque sur une anomalie A, B ou C même si le point est coché", () => {
    expect(closingBlockers(clean({ counts: { "2": 10 } }), allChecked())[0]).toContain("Point 2");
    expect(closingBlockers(clean({ counts: { "15": 4 } }), allChecked())[0]).toContain("Point 15");
  });

  it("garde les BL non signés par le destinataire (point 13) en simple avertissement", () => {
    expect(closingBlockers(clean({ counts: { "13": 269 } }), allChecked())).toEqual([]);
  });

  it("bloque tant qu'un point A, B ou C n'est pas confirmé", () => {
    const c = allChecked();
    delete c.checked["9"];
    expect(closingBlockers(clean(), c)).toEqual([expect.stringContaining("Point 9 à confirmer")]);
  });

  it("ne bloque pas sur les points informatifs D à G", () => {
    expect(closingBlockers(clean({ counts: { "21": 363, "23": 1930, "25": 1 } }), allChecked())).toEqual([]);
  });

  it("exige une justification d'au moins 10 caractères par station sans saisie", () => {
    const s = clean({ counts: { "5": 1 }, stations_without_entries: [{ id: "x", name: "TEST" }] });
    expect(closingBlockers(s, allChecked())).toEqual(["Station sans saisie à justifier : TEST"]);
    expect(closingBlockers(s, { ...allChecked(), notes: { station_x: "court" } })).toHaveLength(1);
    expect(closingBlockers(s, { ...allChecked(), notes: { station_x: "Station fermée en 2026" } })).toEqual([]);
  });
});
