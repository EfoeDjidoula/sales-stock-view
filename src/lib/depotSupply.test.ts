import { describe, expect, it } from "vitest";
import { depotBalances, depotBalances as _depotBalances, lineAmounts, lineBreakdown, orderCounters, planExcess, productBalances, proformaTotals, sumCounters } from "./depotSupply";

describe("approvisionnement dépôt", () => {
  it("calcule HT, taxes et TTC d'une ligne", () => {
    expect(lineAmounts({ qty_litres: 30000, unit_price: 550, tax_rate: 18 })).toEqual({ amount_ht: 16500000, tax_amount: 2970000, amount_ttc: 19470000 });
  });
  it("totalise un pro-forma multi-produits", () => {
    expect(proformaTotals([{ qty_litres: 10000, unit_price: 600, tax_rate: 0 }, { qty_litres: 5000, unit_price: 650, tax_rate: 10 }]).amount_ttc).toBe(9575000);
  });
  it("un BC non payé ne donne aucune quantité disponible à l'enlèvement", () => {
    expect(orderCounters([{ qty_litres: 30000 }], "non_paye")).toEqual({ ordered: 30000, authorized: 0, lifted: 0, available: 0 });
  });
  it("prêt/crédit et paiement direct autorisent la quantité commandée", () => {
    expect(orderCounters([{ qty_litres: 30000, qty_lifted: 0 }], "pret_credit").available).toBe(30000);
    expect(orderCounters([{ qty_litres: 30000, qty_lifted: 12000 }], "paiement_direct").available).toBe(18000);
  });
  it("les soldes s'additionnent sur plusieurs commandes successives", () => {
    const s = sumCounters([orderCounters([{ qty_litres: 20000, qty_lifted: 5000 }], "pret_credit"), orderCounters([{ qty_litres: 10000 }], "non_paye")]);
    expect(s).toEqual({ ordered: 30000, authorized: 20000, lifted: 5000, available: 15000 });
  });

});

describe("bons d'enlèvement", () => {
  const lines = [{ id: "l1", product_id: "gasoil", qty_litres: 30000, qty_lifted: 10000 }, { id: "l2", product_id: "super", qty_litres: 20000 }];
  it("un BC non payé ne laisse rien à enlever", () => {
    expect(productBalances(lines, "non_paye")).toEqual({ gasoil: 0, super: 0 });
  });
  it("le solde déduit les quantités déjà enlevées et les BE établis non signés", () => {
    const b = productBalances(lines, "pret_credit", [
      { proforma_line_id: "l1", qty_litres: 5000, status: "established" },
      { proforma_line_id: "l1", qty_litres: 8000, status: "cancelled" },
    ]);
    expect(b).toEqual({ gasoil: 15000, super: 20000 });
  });
  it("interdit un plan supérieur au solde du BC ou un produit absent du BC", () => {
    const b = productBalances(lines, "paiement_direct");
    expect(planExcess([{ product_id: "gasoil", qty_litres: 12000 }, { product_id: "gasoil", qty_litres: 9000 }], b)).toEqual([{ product_id: "gasoil", requested: 21000, available: 20000 }]);
    expect(planExcess([{ product_id: "petrole", qty_litres: 1000 }], b)).toEqual([{ product_id: "petrole", requested: 1000, available: 0 }]);
    expect(planExcess([{ product_id: "super", qty_litres: 20000 }], b)).toEqual([]);
  });
});

import { productCounters, isEditableOrder } from "./depotSupply";
describe("productCounters", () => {
  it("sépare Super et Gasoil au lieu de cumuler", () => {
    const r = productCounters([
      { status: "paiement_direct", lines: [{ product_id: "s", product_name: "Super", qty_litres: 30000, qty_lifted: 10000 }, { product_id: "g", product_name: "Gasoil", qty_litres: 20000 }] },
      { status: "non_paye", lines: [{ product_id: "s", product_name: "Super", qty_litres: 5000 }] },
    ]);
    expect(r.find((x) => x.product_id === "s")).toMatchObject({ ordered: 35000, authorized: 30000, lifted: 10000, available: 20000 });
    expect(r.find((x) => x.product_id === "g")).toMatchObject({ ordered: 20000, available: 20000 });
  });
});
describe("isEditableOrder", () => {
  it("refuse dès qu'un bon d'enlèvement existe", () => {
    expect(isEditableOrder(0, [{ qty_lifted: 0 }])).toBe(true);
    expect(isEditableOrder(1, [{ qty_lifted: 0 }])).toBe(false);
    expect(isEditableOrder(0, [{ qty_lifted: 5 }])).toBe(false);
  });
});


describe("depotBalances", () => {
  const orders = [
    { depot_id: "D1", status: "paiement_direct" as const, lines: [{ id: "a", product_id: "SUPER", qty_litres: 30000, qty_lifted: 10000 }] },
    { depot_id: "D1", status: "pret_credit" as const, lines: [{ id: "b", product_id: "SUPER", qty_litres: 20000 }, { id: "c", product_id: "GASOIL", qty_litres: 15000 }] },
    { depot_id: "D1", status: "non_paye" as const, lines: [{ id: "d", product_id: "GASOIL", qty_litres: 99000 }] },
    { depot_id: "D2", status: "paiement_direct" as const, lines: [{ id: "e", product_id: "SUPER", qty_litres: 50000 }] },
  ];
  it("pools paid/credit orders of the depot per product, without a specific PO", () => {
    expect(_depotBalances(orders, "D1", [{ proforma_line_id: "b", qty_litres: 5000, status: "established" }])).toEqual({ SUPER: 35000, GASOIL: 15000 });
  });
  it("ignores other depots and unpaid orders", () => {
    expect(_depotBalances(orders, "D2")).toEqual({ SUPER: 50000 });
  });
  it("BE puise d'abord dans le stock initial du dépôt : 10 000 L initial − 4 000 L déjà enlevés + BC 20 000 L = 26 000 L", () => {
    const orders = [{ depot_id: "D1", status: "paiement_direct" as const, lines: [{ id: "x", product_id: "SUPER", qty_litres: 20000 }] }];
    const lift = [{ proforma_line_id: null, qty_litres: 4000, status: "signed" as const, product_id: "SUPER", depot_id: "D1" }, { proforma_line_id: null, qty_litres: 3000, status: "cancelled" as const, product_id: "SUPER", depot_id: "D1" }];
    expect(depotBalances(orders, "D1", lift, [{ depot_id: "D1", product_id: "SUPER", quantity: 10000 }])).toEqual({ SUPER: 26000 });
  });
});

describe("décomposition fiscale Bénin (pro-forma dépôt)", () => {
  it("reproduit la facture dépôt : 35 000 L Gasoil", () => {
    const b = lineBreakdown({ qty_litres: 35000, unit_price: 470.228, tsupp_per_l: 116, rcs_per_l: 4, sts_per_l: 2, tax_rate: 18 });
    expect(b.base).toBe(16457980); expect(b.tsupp).toBe(4060000); expect(b.amount_ht).toBe(20517980);
    expect(b.rcs).toBe(140000); expect(b.sts).toBe(70000); expect(b.vat).toBe(3693236); expect(b.amount_ttc).toBe(24421216);
  });
  it("garde le calcul simple sans taxes par litre", () => {
    expect(lineBreakdown({ qty_litres: 100, unit_price: 10, tax_rate: 18 }).amount_ttc).toBe(1180);
  });
});

import { structureTaxes } from "./depotSupply";
describe("structureTaxes", () => {
  const els = [
    { label: "TAXE SPECIFIQUE UNIQUE SUR LES PRODUITS PETROLIERS (TSUPP)", super: 172.19, gasoil: 116 },
    { label: "REGULATION CONTRÔLE DU SECTEUR", super: 4, gasoil: 4 },
    { label: "STOCK DE SECURITE", super: 2, gasoil: 2 },
  ];
  it("lit la TSUPP Gasoil et Super de la structure", () => {
    expect(structureTaxes(els, "GASOIL")).toEqual({ tsupp: 116, rcs: 4, sts: 2 });
    expect(structureTaxes(els, "Super")).toEqual({ tsupp: 172.19, rcs: 4, sts: 2 });
  });
});
