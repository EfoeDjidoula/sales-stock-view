import {describe,it,expect} from 'vitest';
import {normalizeMenu} from './menuAliases';
describe('anciens accès menus',()=>{
 it('ramène les compartiments à la réception sans perdre le pays',()=>{const p=new URLSearchParams('tab=depotage_compartiment&country=bj');expect(normalizeMenu(p)).toBe('depotage');expect(p.get('reception')).toBe('pending');expect(p.get('country')).toBe('bj');});
 it('ramène l’ancien camion à la flotte existante',()=>{const p=new URLSearchParams('tab=camions');expect(normalizeMenu(p)).toBe('logistique_avancee');expect(p.get('logi')).toBe('vehicles');});
 it('garde les destinations B2B, proformas et Pro des signets',()=>{for(const [old,key,value,dest] of [['b2b','client_section','b2b','clients'],['proforma','commerce','proformas','commandes'],['suite_pro','report_section','pro','rapports']]){const p=new URLSearchParams({tab:old});expect(normalizeMenu(p)).toBe(dest);expect(p.get(key)).toBe(value);}});
});
