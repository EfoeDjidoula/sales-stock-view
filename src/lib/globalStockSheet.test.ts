import { describe, it, expect } from "vitest";
import { buildGlobalSheet, depotAvailable, splitByStation } from "./globalStockSheet";

describe("fiche globale produit", () => {
  it("fin de journée = départ + achats − enlèvements, report au jour suivant", () => {
    const p = [{ date: "2026-11-24", number: "A", proforma: "", depot: "", qty: 45000 }, { date: "2026-11-25", number: "B", proforma: "", depot: "", qty: 20000 }];
    const l = [{ date: "2026-11-25", number: "BE", truck: "", driver: "", qty: 39000, stations: [] }];
    const d = buildGlobalSheet(p, l, "2026-11-25", "2026-11-26");
    expect(d[0].opening).toBe(45000);
    expect(d[0].closing).toBe(26000);
    expect(d[1].opening).toBe(26000);
  });
  it("ventile un camion de 25 000 L par station", () => {
    expect(splitByStation(25000, [{ name: "Akassato", qty: 10000 }, { name: "Allada", qty: 15000 }])).toEqual([{ name: "Akassato", qty: 10000 }, { name: "Allada", qty: 15000 }]);
    expect(splitByStation(25000, [{ name: "Akassato", qty: 10000 }]).at(-1)).toEqual({ name: "Non ventilé", qty: 15000 });
  });
  it("stock dépôt réel = initial 10 000 + BC 45 000 − BE 39 000", () => {
    const p = [{ date: "2026-11-01", number: "Stock initial", proforma: "", depot: "", qty: 10000 }, { date: "2026-11-24", number: "A", proforma: "", depot: "", qty: 45000 }];
    const l = [{ date: "2026-11-25", number: "BE", truck: "", driver: "", qty: 39000, stations: [] }];
    expect(depotAvailable(p, l)).toBe(16000);
    expect(buildGlobalSheet(p, l, "2026-11-25", "2026-11-25")[0].opening).toBe(55000);
  });
});

import { depotLedgerInputs } from './globalStockSheet';
describe('source commune des fiches dépôt', () => {
  const base = {depot_id:'d',product_id:'g',movement_date:'2026-12-01T12:00:00Z'};
  const info = () => ({truck:'',driver:'',stations:[]});
  it('compte une entrée BC, une sortie BE et sa compensation une seule fois', () => {
    const {purchases,liftings} = depotLedgerInputs([
      {...base,movement_type:'initial',quantity:1000},
      {...base,movement_type:'entry',quantity:10000},
      {...base,movement_type:'exit',quantity:6000},
      {...base,movement_type:'entry',quantity:6000},
      {...base,movement_type:'inventory',quantity:0},
    ],'g','d',()=>'',info);
    expect(depotAvailable(purchases,liftings)).toBe(11000);
    expect(buildGlobalSheet(purchases,liftings,'2026-12-01','2026-12-01')[0].closing).toBe(11000);
  });
  it('sépare les produits et les dépôts', () => {
    const result=depotLedgerInputs([{...base,movement_type:'entry',quantity:1000},
      {...base,product_id:'s',movement_type:'entry',quantity:9000},
      {...base,depot_id:'x',movement_type:'entry',quantity:8000}], 'g','d',()=>'',info);
    expect(depotAvailable(result.purchases,result.liftings)).toBe(1000);
  });
});
