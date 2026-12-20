export interface CustomerOrderLine {
 id: string; customer_order_id: string; client_id: string; client_name: string; product_id: string; product_name: string;
 reference: string; order_date: string; status: string; ordered_litres: number; delivered_litres: number;
 reserved_litres: number; remaining_litres: number; available_litres: number; notes?: string;
 /** Global = held by the main account and deliverable to every site listed in site_ids. */
 is_global?: boolean; account_id?: string; account_name?: string; site_ids?: string[];
 deliveries: {load_id:string; trip:string; site?:string|null; planned_litres:number; delivered_litres:number|null; delivered_at:string|null; invoice:string|null}[];
}
export function customerOrderStage(line: Pick<CustomerOrderLine,'status'|'delivered_litres'|'ordered_litres'>) {
 if (line.status === 'cancelled') return 'Annulé';
 if (line.status === 'closed') return 'Clôturé';
 if (Number(line.delivered_litres) >= Number(line.ordered_litres)) return 'Soldé';
 return Number(line.delivered_litres)>0 ? 'En cours' : 'En attente';
}
/** A specific order serves only its own client or site; a global one serves every site of its account. */
export function customerOrderCovers(o: Pick<CustomerOrderLine,'client_id'|'is_global'|'site_ids'>,client: string) {
 return !!client && (o.client_id===client || (!!o.is_global && (o.site_ids??[]).includes(client)));
}
export function customerOrderScope(o: Pick<CustomerOrderLine,'client_name'|'is_global'>) {
 return o.is_global ? 'Global — tous les sites' : `Spécifique — ${o.client_name}`;
}
export function eligibleCustomerOrders(orders: CustomerOrderLine[],client: string,product: string) {
 return orders.filter(o=>customerOrderCovers(o,client) && o.product_id===product && o.status==='active' && Number(o.available_litres)>0);
}
export function customerPlanFits(orders: CustomerOrderLine[], plan: {destination_type:string;client_id:string;product_id:string;qty_litres:string|number;customer_order_line_id?:string}[]) {
 const totals=new Map<string,number>();
 for (const l of plan.filter(l=>l.destination_type==='client')) {
  const o=orders.find(o=>o.id===l.customer_order_line_id);
  if (!o || o.status!=='active' || !customerOrderCovers(o,l.client_id) || o.product_id!==l.product_id || !(Number(l.qty_litres)>0)) return false;
  const qty=(totals.get(o.id)??0)+Number(l.qty_litres); totals.set(o.id,qty);
  if (qty>Number(o.available_litres)) return false;
 }
 return true;
}
