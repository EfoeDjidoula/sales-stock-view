import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Blob as NodeBlob } from "node:buffer";
import ExcelJS from "exceljs";
import { documentLabel, documentLabels, documentTemplate, documentTemplateFor } from "./documentLanguage";
import { documentTranslations } from "./documentTranslations";
import { exportProformaPdf, proformaVatLabel, computeTotals, type ProformaLine } from "./proforma";
import { exportGlobalXlsx } from "./ecapExport";
import { jsPDF } from "./pdf";
import { setActiveBrand, DEFAULT_BRAND } from "./branding";

const line: ProformaLine = { product: "gasoil", productLabel: "Premium Diesel CUSTOM-42", quantity: 1000,
  breakdown: { ttc: 720, baseTaxable: 500, tva: 90, baseExoneree: 130, tvaRate: 0.18 } };

beforeEach(() => {
  document.documentElement.lang = "fr";
  setActiveBrand({ ...DEFAULT_BRAND, companyName: "ACCOUNT 42", taxId: "001234", bankDetails: "BANK 77" });
});
afterEach(() => { document.documentElement.lang = "fr"; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("document language rules", () => {
  it("changes with the session without reimporting the module", () => {
    const headers = ["Produit", "Qté (L)"];
    expect(documentLabels(headers)).toEqual(headers);
    document.documentElement.lang = "en";
    expect(documentLabels(headers)).toEqual(["Product", "Qty (L)"]);
    expect(headers).toEqual(["Produit", "Qté (L)"]);
    document.documentElement.lang = "fr";
    expect(documentLabels(headers)).toEqual(headers);
  });
  it("translates only the template, never the inserted business values", () => {
    document.documentElement.lang = "en";
    const name = "Produit {x} — Station Française";
    expect(documentTemplate`Client : ${name}`).toBe(`Customer: ${name}`);
    expect(documentTemplateFor("fr")`Client : ${name}`).toBe(`Client : ${name}`);
    expect(documentLabel("001-PO-2026")).toBe("001-PO-2026");
  });
  it("keeps every translation placeholder, so values cannot be dropped or added", () => {
    for (const [from, to] of Object.entries(documentTranslations)) {
      expect(to.match(/\{x\}/g)?.length ?? 0, from).toBe(from.match(/\{x\}/g)?.length ?? 0);
    }
  });
  it("generates English and French proformas with the same quantities and totals", async () => {
    vi.stubGlobal("Blob", NodeBlob);
    const meta = { number: "PF-001", date: "2026-12-20", client: { name: "Produit — CLIENT 42" } };
    const originalLine = structuredClone(line);
    for (const lang of ["fr", "en"] as const) {
      document.documentElement.lang = lang;
      const pdf = exportProformaPdf([line], meta, "ACCOUNT 42", true)!;
      const bytes = await (pdf as unknown as NodeBlob).text();
      expect(bytes).toContain(lang === "en" ? "PROFORMA INVOICE" : "FACTURE PROFORMA");
      expect(bytes).toContain(lang === "en" ? "720,000 FCFA" : "720 000 FCFA");
      expect(bytes).toContain("PF-001");
      expect(bytes).toContain("Premium Diesel CUSTOM-42");
    }
    expect(line).toEqual(originalLine);
  });
  it("keeps official equalisation letterheads in French during an English session", () => {
    document.documentElement.lang = "en";
    const doc = new jsPDF({ compress: false });
    doc.documentLanguage = "fr";
    doc.text("PEREQUATION", 10, 10);
    const pdf = doc.output();
    expect(pdf).toContain("IFU : 001234");
    expect(pdf).toContain("Banque : BANK 77");
    expect(pdf).not.toContain("Tax ID:");
  });
  it("shows the official rate frozen for the country instead of a fixed 18 percent", () => {
    const countryLine = { ...line, breakdown: { ...line.breakdown, tvaRate: 0.2, tva: 100 } };
    const before = computeTotals([countryLine]);
    expect(proformaVatLabel([countryLine])).toBe("TVA (20 %)");
    document.documentElement.lang = "en";
    expect(proformaVatLabel([countryLine])).toBe("VAT (20 %)");
    expect(computeTotals([countryLine])).toEqual(before);
    expect(proformaVatLabel([{ ...countryLine, breakdown: { ...countryLine.breakdown, baseTaxable: 0 } }])).toBe("VAT");
  });
  it("writes localized XLSX headers with unchanged numeric ledger cells", async () => {
    vi.stubGlobal("Blob", NodeBlob);
    const blobs: NodeBlob[] = [];
    vi.stubGlobal("URL", { createObjectURL: (blob: NodeBlob) => { blobs.push(blob); return "blob:test"; } });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const days = [{ date: "2026-12-20", opening: 5000, inQty: 1000, outQty: 500, closing: 5500, byStation: { "Station Française": 500 },
      purchases: [{ date: "2026-12-20", number: "PO-001", depot: "Dépôt CLIENT", proforma: "PF-001", qty: 1000 }],
      liftings: [{ date: "2026-12-20", number: "BE-001", truck: "TRUCK-001", driver: "CHAUFFEUR 42", qty: 500,
        stations: [{ name: "Station Française", qty: 500 }] }] }];
    for (const lang of ["fr", "en"] as const) {
      document.documentElement.lang = lang;
      await exportGlobalXlsx(days, "Super", "2026-12-20", "2026-12-20", "ACCOUNT 42");
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await blobs.at(-1)!.arrayBuffer());
      expect(wb.worksheets[0].name).toBe(lang === "en" ? "Visual summary" : "Synthèse visuelle");
      const values: unknown[] = [];
      wb.worksheets.slice(1).forEach(ws => ws.eachRow(row => row.eachCell(cell => values.push(cell.value))));
      expect(values).toContain(lang === "en" ? "Movement" : "Mouvement");
      expect(values).toContain("Station Française");
      expect(values).toContain(5500);
      expect(values).toContain(1000);
    }
    expect(days[0].closing).toBe(5500);
  });
});
