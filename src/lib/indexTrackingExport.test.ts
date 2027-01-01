import { describe, expect, it } from "vitest";
import { buildDayBlock, pistolLabel, type DayInput, type TrackPump, type TrackTank } from "./indexTrackingExport";

const tanks: TrackTank[] = [
  { id: "ts1", name: "CUVE SUPER 1", capacity: 15000, productType: "super" },
  { id: "ts2", name: "CUVE SUPER 2", capacity: 5000, productType: "super" },
  { id: "tg1", name: "CUVE GASOIL 1", capacity: 15000, productType: "gasoil" },
];
const pumps: TrackPump[] = [
  { id: "s1", name: "S1", position: 1, productType: "super", tankId: "ts1" },
  { id: "s2", name: "S2", position: 2, productType: "super", tankId: "ts1" },
  { id: "s3", name: "S3", position: 3, productType: "super", tankId: "ts2" },
  { id: "g1", name: "G1", position: 1, productType: "gasoil", tankId: "tg1" },
];
const day: DayInput = {
  date: "2026-11-22",
  pumps: [
    { pumpId: "g1", tankId: "tg1", productType: "gasoil", depart: 711428.35, arrivee: 712337.29, retour: 0 },
    { pumpId: "s2", tankId: "ts1", productType: "super", depart: 290257.45, arrivee: 290579.66, retour: 10 },
    { pumpId: "s1", tankId: "ts1", productType: "super", depart: 207921.05, arrivee: 208437.41, retour: 0 },
    { pumpId: "s3", tankId: "ts2", productType: "super", depart: 131824.32, arrivee: 132070.27, retour: 0 },
  ],
  readings: [
    { tankId: "ts1", ouverture: 11524, depotage: 5000, reception: 4980, refs: "APP-1", sortie: 828.57, cloture: 15695.43, jauge: 15650, ecart: -45.43 },
  ],
  receptions: [{ tankId: "ts1", reference: "APP-1", bl: "4827", driver: "YAYA", qty: 5000, measured: 4980 }],
  prices: { super: 695, gasoil: 720 },
  sales: { autoconso: 0, bonsClients: 1000, tickets: 0, cartes: 0, momo: 500, aVerser: null, banque: 0, ecart: null, banqueNom: "SGB", bv: "296787", venteGlobale: null },
};

describe("suivi des index : une ligne par pistolet", () => {
  const b = buildDayBlock(day, pumps, tanks);

  it("garde l'index de chaque pistolet, sans jamais les additionner", () => {
    expect(b.rows.map((r) => r[1])).toEqual(["SUPER 1", "SUPER 2", "SUPER 3", "GASOIL 1", "TOTAL"]);
    expect(b.rows[0].slice(2, 5)).toEqual([208437.41, 207921.05, 516.36]);
    expect(b.rows[1].slice(2, 5)).toEqual([290579.66, 290257.45, 322.21]);
    expect(b.rows[3].slice(2, 5)).toEqual([712337.29, 711428.35, 908.94]);
  });

  it("ne fusionne jamais les colonnes d'index (produit, arrivée, départ, quantité, retour)", () => {
    expect(b.merges.filter(([, c]) => [1, 2, 3, 4, 6].includes(c))).toEqual([]);
  });

  it("fusionne le cumul et le suivi de stock par cuve, le prix et le montant par produit", () => {
    expect(b.rows[0][5]).toBe(838.57);
    expect(b.rows[0][7]).toBe(828.57); // cumul − retour en cuve
    expect(b.merges).toContainEqual([0, 5, 1, 5]);
    expect(b.merges).toContainEqual([0, 21, 1, 21]);
    expect(b.merges).toContainEqual([0, 8, 2, 8]);
    expect(b.merges.some(([r1, c, r2]) => c === 5 && r1 === 2 && r2 === 2)).toBe(false);
    expect(b.rows[0][21]).toBe("CUVE SUPER 1 (15 000 L)".replace(" ", (15000).toLocaleString("fr-FR").charAt(2)));
    expect(b.rows[0][9]).toBe(746781.65); // (828.57 + 245.95) × 695
  });

  it("reporte le dépotage de la cuve : quantité, BL, chauffeur et écart après dépotage", () => {
    expect(b.rows[0].slice(22, 31)).toEqual([11524, 5000, "4827", "YAYA", -20, 828.57, 15695.43, 15650, -45.43]);
    expect(b.rows[2].slice(22, 27)).toEqual([null, null, null, null, null]);
  });

  it("place le détail des ventes une fois par journée et date tout le bloc", () => {
    expect(b.merges).toContainEqual([0, 10, 3, 10]);
    expect(b.merges).toContainEqual([0, 0, 4, 0]);
    expect((b.rows[0][0] as Date).toISOString().slice(0, 10)).toBe("2026-11-22");
    expect(b.rows[4][9]).toBe(1401218.45);
    expect(b.rows[4][14]).toBe(1400218.45);
    expect(b.liters).toEqual({ super: 1074.52, gasoil: 908.94 });
    expect(b.pistols).toHaveLength(4);
  });

  it("nomme les pistolets comme dans le fichier d'origine", () => {
    expect(pistolLabel("s4", "super")).toBe("SUPER 4");
    expect(pistolLabel("G 2", "gasoil")).toBe("GASOIL 2");
    expect(pistolLabel("Audit pompe 1", "super")).toBe("AUDIT POMPE 1");
  });
});
