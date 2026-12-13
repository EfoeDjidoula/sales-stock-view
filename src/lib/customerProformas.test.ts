import {describe,it,expect} from 'vitest';
import {proformaStage,canConvertProforma,proformaQuantities} from './customerProformas';
describe('proformas clients',()=>{
 it('refuse tout volume négatif même si un autre produit est positif',()=>{expect(()=>proformaQuantities('-1','10')).toThrow();});
 it('exige au moins un produit positif',()=>{expect(()=>proformaQuantities('','0')).toThrow();expect(proformaQuantities('10','')).toEqual([{product:'super',quantity:10}]);});
 it('ne convertit qu’une proforma acceptée et valide',()=>{expect(canConvertProforma({status:'issued',valid_until:'2026-12-31',customer_order_id:null},'2026-12-13')).toBe(false);expect(canConvertProforma({status:'accepted',valid_until:'2026-12-13',customer_order_id:null},'2026-12-13')).toBe(true);});
 it('ne convertit pas deux fois ni après expiration',()=>{expect(canConvertProforma({status:'accepted',valid_until:'2026-12-12',customer_order_id:null},'2026-12-13')).toBe(false);expect(canConvertProforma({status:'accepted',valid_until:'2026-12-31',customer_order_id:'bc'},'2026-12-13')).toBe(false);});
 it('l’expiration ne réécrit pas un document déjà annulé ou converti',()=>{expect(proformaStage({status:'issued',valid_until:'2026-12-12'},'2026-12-13')).toBe('Expirée');expect(proformaStage({status:'converted',valid_until:'2026-12-12'},'2026-12-13')).toBe('Convertie en BC');});
});
