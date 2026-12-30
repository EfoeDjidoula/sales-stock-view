import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { autoChart, autoKpis, looseNumber, styledBuffer } from "./excelStyle";
import { niceScale } from "./excelCharts";

describe("charte Excel", () => {
  it("lit les nombres formatés sans confondre les dates et les références", () => {
    expect(looseNumber("1 234 L")).toBe(1234);
    expect(looseNumber("12,5 %")).toBe(12.5);
    expect(looseNumber("20/12/2026")).toBeNull();
    expect(looseNumber("BE-001")).toBeNull();
  });
  it("classe les lignes par montant et ignore les colonnes de prix ou d'index", () => {
    const chart = autoChart({ sheet: "S", headers: ["Station", "PU", "Montant"], rows: [["A", 695, 100], ["B", 695, 300], ["A", 695, 50]], totals: [] });
    expect(chart).toMatchObject({ type: "hbar", labels: ["B", "A"], values: [300, 150] });
    expect(autoChart({ sheet: "S", headers: ["Pompe", "Index arrivée"], rows: [["P1", 10], ["P2", 20]], totals: [] })).toBeNull();
  });
  it("trace une évolution quand la première colonne est une date", () => {
    const chart = autoChart({ sheet: "S", headers: ["Date", "Volume (L)"], rows: [["01/12/2026", 5], ["02/12/2026", 7], ["03/12/2026", 6]], totals: [] });
    expect(chart).toMatchObject({ type: "line", series: [{ values: [5, 7, 6] }] });
  });
  it("tire les indicateurs de la ligne de total", () => {
    expect(autoKpis([{ sheet: "S", headers: ["Station", "Montant"], rows: [["A", 1], ["B", 2]], totals: [["TOTAL", 3]] }])).toEqual([{ label: "Montant", value: 3 }]);
  });
  it("garde zéro dans l'axe, y compris pour des écarts négatifs", () => {
    const s = niceScale([-30, 120]);
    expect(s.min).toBeLessThanOrEqual(-30); expect(s.max).toBeGreaterThanOrEqual(120); expect(s.ticks).toContain(0);
  });
  it("habille le classeur sans modifier les valeurs ni la structure d'un fichier relu à l'import", async () => {
    const build = () => { const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet("PARAKOU");
      ws.addRow(["DATE", "MONTANT"]).font = { bold: true }; ws.addRow(["01/12/26", 1200.5]); ws.addRow(["TOTAL", 1200.5]); return wb; };
    const read = async (buffer: ExcelJS.Buffer) => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buffer); return wb.getWorksheet("PARAKOU")!; };
    const kept = await read(await styledBuffer(build(), { title: "Suivi", keepLayout: true }));
    expect(kept.getRow(1).getCell(1).value).toBe("DATE");
    expect(kept.getRow(2).getCell(2).value).toBe(1200.5);
    const titled = await read(await styledBuffer(build(), { title: "Suivi" }));
    expect(titled.getRow(1).getCell(1).value).toBe("Suivi");
    expect(titled.getRow(4).getCell(1).value).toBe("DATE");
    expect(titled.getRow(5).getCell(2).value).toBe(1200.5);
    expect(titled.getRow(6).getCell(1).font?.bold).toBe(true);
  });
});
