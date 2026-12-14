import { describe, expect, it } from "vitest";
import { isDepotProformaDuplicate } from "./DepotSupplyTab";

describe("classification des erreurs de pro-forma dépôt", () => {
  const message = 'duplicate key value violates unique constraint "depot_proformas_tenant_id_country_id_supplier_id_number_key"';

  it("reconnaît le doublon de référence fournisseur", () => {
    expect(isDepotProformaDuplicate({ code: "23505", message })).toBe(true);
  });

  it("ne masque pas un autre doublon ou une autre erreur", () => {
    expect(isDepotProformaDuplicate({ code: "23505", message: 'duplicate key value violates unique constraint "depot_purchase_orders_number_key"' })).toBe(false);
    expect(isDepotProformaDuplicate({ code: "42501", message })).toBe(false);
    expect(isDepotProformaDuplicate({})).toBe(false);
  });
});