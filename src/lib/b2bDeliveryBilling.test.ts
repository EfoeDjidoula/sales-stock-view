import { describe, expect, it } from "vitest";
import { deliveredLitres, deliveryBillingStatus, siteDeliveryAmount } from "./b2bDeliveryBilling";

describe("B2B delivery billing", () => {
  it("uses the official structure price less the per-litre discount", () => {
    expect(siteDeliveryAmount(5000, 765, 10)).toBe(3775000);
  });
  it("defaults to the official price when the discount is zero", () => {
    expect(siteDeliveryAmount(5000, 765, 0)).toBe(3825000);
  });
  it("rejects negative discounts", () => {
    expect(() => siteDeliveryAmount(5000, 720, -1)).toThrow();
  });
  it("rejects discounts reaching the official price", () => {
    expect(() => siteDeliveryAmount(5000, 720, 720)).toThrow();
  });
  it("counts a validated reception once even when returned twice", () => {
    expect(deliveredLitres([{ id: "a", litres: 5000 }, { id: "a", litres: 5000 }])).toBe(5000);
  });
  it("uses actual delivered compartment quantities (15000 L), not planned volume", () => {
    expect(deliveredLitres([{ id: "a", litres: 5000 }, { id: "b", litres: 5000 }, { id: "c", litres: 2000 }, { id: "d", litres: 3000 }])).toBe(15000);
  });
  it("does not mark a delivery without a billing journal record as invoiceable", () => {
    expect(deliveryBillingStatus({ consumption_id: null, billed: false })).toBe("pending_price");
  });
  it("marks the linked unbilled delivery as invoiceable", () => {
    expect(deliveryBillingStatus({ consumption_id: "consumption", billed: false })).toBe("unbilled");
  });
  it("does not offer an already invoiced delivery again", () => {
    expect(deliveryBillingStatus({ consumption_id: "consumption", billed: true })).toBe("billed");
  });
});