import {describe,it,expect} from 'vitest';
import {customerOrderStage,customerPlanFits,eligibleCustomerOrders,type CustomerOrderLine} from './customerOrders';
const o={id:'a',client_id:'c',product_id:'g',status:'active',ordered_litres:45000,delivered_litres:10000,reserved_litres:20000,available_litres:15000} as CustomerOrderLine;
const line={destination_type:'client',client_id:'c',product_id:'g',qty_litres:10000,customer_order_line_id:'a'};
describe('commandes clients',()=>{
 it('propose uniquement le client et le produit disposant d’un reliquat libre',()=>expect(eligibleCustomerOrders([o,{...o,id:'b',product_id:'s'},{...o,id:'d',client_id:'x'},{...o,id:'e',available_litres:0}], 'c','g')).toEqual([o]));
 it('cumule tous les compartiments affectés au même BC',()=>{expect(customerPlanFits([o],[line,{...line,qty_litres:5000}])).toBe(true);expect(customerPlanFits([o],[line,line])).toBe(false);});
 it('refuse un client sans BC et un produit incompatible',()=>{expect(customerPlanFits([o],[{...line,customer_order_line_id:''}])).toBe(false);expect(customerPlanFits([o],[{...line,product_id:'s'}])).toBe(false);});
 it('la tournée station ne nécessite pas de BC client',()=>expect(customerPlanFits([],[{...line,destination_type:'station',customer_order_line_id:''}])).toBe(true));
 it('ne solde que les litres réellement livrés',()=>{expect(customerOrderStage(o)).toBe('En cours');expect(customerOrderStage({...o,delivered_litres:45000})).toBe('Soldé');expect(customerOrderStage({...o,status:'closed'})).toBe('Clôturé');});
});
