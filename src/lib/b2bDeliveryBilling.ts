export interface B2BDelivery {
  id: string; client_id: string; product_id: string; litres: number;
  delivered_at: string; trip_reference: string; bl_number: string | null;
  client_name: string; product_name: string; consumption_id: string | null;
  unit_price: number | null; amount: number | null; billed: boolean;
  official_unit_price?: number | null; discount_per_litre?: number;
  /** client_id is the billed main account; site_* is where the truck delivered. */
  site_id?: string; site_name?: string;
}

export function siteDeliveryAmount(litres: number, officialPrice: number, discountPerLitre: number) {
  if (!Number.isFinite(litres) || !Number.isFinite(officialPrice) || !Number.isFinite(discountPerLitre) || litres < 0 || officialPrice <= 0 || discountPerLitre < 0 || discountPerLitre >= officialPrice) throw new Error("Prix ou remise invalide");
  return Math.round(litres * (officialPrice - discountPerLitre) * 100) / 100;
}

export function deliveryBillingStatus(delivery: Pick<B2BDelivery, "consumption_id" | "billed">) {
  return delivery.billed ? "billed" : delivery.consumption_id ? "unbilled" : "pending_price";
}

/** Invoice eligibility is never inferred from the truck's planned volume. */
export function deliveredLitres(deliveries: Pick<B2BDelivery, "id" | "litres">[]) {
  const unique = new Map(deliveries.map(d => [d.id, d]));
  return [...unique.values()].reduce((sum, d) => sum + Number(d.litres), 0);
}