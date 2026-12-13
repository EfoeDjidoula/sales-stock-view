export interface CustomerOrderLine {
 id: string; customer_order_id: string; client_id: string; client_name: string; product_id: string; product_name: string;
 reference: string; order_date: string; status: string; ordered_litres: number; delivered_litres: number;
 reserved_litres: number; remaining_litres: number; available_litres: number; notes?: string;
 deliveries: {load_id:string; trip:string; planned_litres:number; delivered_litres:number|null; delivered_at:string|null; invoice:string|null}[];
}
export function customerOrderStage(line: Pick<CustomerOrderLine,'status'|'delivered_litres'|'ordered_litres'>) {
 if (line.status === 'cancelled') return 'Annulé';
 if (line.status === 'closed') return 'Clôturé';
 if (Number(line.delivered_litres) >= Number(line.ordered_litres)) return 'Soldé';
 return Number(line.delivered_litres)>0 ? 'En cours' : 'En attente';
}
export function eligibleCustomerOrders(orders: CustomerOrderLine[],client: string,product: string) {
 return orders.filter(o=>o.client_id===client && o.product_id===product && o.status==='active' && Number(o.available_litres)>0);
}
export function customerPlanFits(orders: CustomerOrderLine[], plan: {destination_type:string;client_id:string;product_id:string;qty_litres:string|number;customer_order_line_id?:string}[]) {
 const totals=new Map<string,number>();
 for (const l of plan.filter(l=>l.destination_type==='client')) {
  const o=orders.find(o=>o.id===l.customer_order_line_id);
  if (!o || o.status!=='active' || o.client_id!==l.client_id || o.product_id!==l.product_id || !(Number(l.qty_litres)>0)) return false;
  const qty=(totals.get(o.id)??0)+Number(l.qty_litres); totals.set(o.id,qty);
  if (qty>Number(o.available_litres)) return false;
 }
 return true;
}
