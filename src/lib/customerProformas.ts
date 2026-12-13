import type { ProformaLine, ProformaClientInfo } from './proforma';
export interface CustomerProforma {
 id: string; tenant_id: string; country_id: string; client_id: string; number: string; issue_date: string; valid_until: string;
 status: string; pdf_path: string | null; customer_order_id: string | null;
 snapshot: {lines: (ProformaLine & {product_id:string})[];client:ProformaClientInfo;company:string;structureLabel:string;countryName:string};
}
export function proformaStage(p: Pick<CustomerProforma,'status'|'valid_until'>,today:string) {
 if (['issued','accepted'].includes(p.status) && p.valid_until<today) return 'Expirée';
 return ({draft:'Brouillon',issued:'Émise',accepted:'Acceptée',cancelled:'Annulée',converted:'Convertie en BC'} as Record<string,string>)[p.status] ?? p.status;
}
export function canConvertProforma(p:Pick<CustomerProforma,'status'|'valid_until'|'customer_order_id'>,today:string) {
 return p.status==='accepted' && p.valid_until>=today && !p.customer_order_id;
}
export function proformaQuantities(superQty:string,gasoilQty:string) {
 const values=[{product:'super',quantity:Number(superQty)},{product:'gasoil',quantity:Number(gasoilQty)}];
 if(values.some(l=>!Number.isFinite(l.quantity)||l.quantity<0)) throw new Error('Les volumes doivent être positifs.');
 const lines=values.filter(l=>l.quantity>0);if(!lines.length)throw new Error('Saisissez au moins un volume positif.');return lines;
}
