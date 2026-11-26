import { describe, expect, it } from "vitest";
import { computeInvoice, financialYear, invoiceNumber, isValidGstin, isValidHsn, LABOUR_SAC, taxLine } from "./gst";

describe("GST", () => {
  it("splits intra-state GST into equal CGST and SGST", () => {
    const l = taxLine({ kind: "part", description: "Oil filter", code: "8421", qty: 100, unitPrice: 35000, gstRate: 18 }, false);
    expect(l.taxable).toBe(35000);
    expect(l.cgst).toBe(3150);
    expect(l.sgst).toBe(3150);
    expect(l.igst).toBe(0);
    expect(l.total).toBe(41300);
  });

  it("charges IGST for inter-state supply", () => {
    const l = taxLine({ kind: "labour", description: "General service", code: LABOUR_SAC, qty: 100, unitPrice: 120000, gstRate: 18 }, true);
    expect(l.igst).toBe(21600);
    expect(l.cgst + l.sgst).toBe(0);
  });

  it("handles fractional quantities and rounds per component", () => {
    const l = taxLine({ kind: "part", description: "Engine oil 5W-30", code: "27101980", qty: 350, unitPrice: 54999, gstRate: 18 }, false);
    expect(l.taxable).toBe(192497); // 549.99 x 3.5 = 1924.965 -> 1924.97
    expect(l.cgst).toBe(17325); // 9% of 1924.97 = 173.247 -> 173.25
    expect(l.total).toBe(192497 + 2 * 17325);
  });

  it("totals parts and labour separately and rounds to the rupee", () => {
    const t = computeInvoice([
      { kind: "part", description: "Brake pads", code: "8708", qty: 100, unitPrice: 189950, gstRate: 18 },
      { kind: "labour", description: "Brake service", code: LABOUR_SAC, qty: 100, unitPrice: 45000, gstRate: 18 },
    ]);
    expect(t.partsTaxable).toBe(189950);
    expect(t.labourTaxable).toBe(45000);
    expect(t.taxable).toBe(234950);
    expect(t.total).toBe(t.taxable + t.cgst + t.sgst);
    expect(t.grandTotal % 100).toBe(0);
    expect(t.grandTotal - t.total).toBe(t.roundOff);
    expect(Math.abs(t.roundOff)).toBeLessThanOrEqual(50);
  });

  it("rejects unsupported rates", () => {
    expect(() => taxLine({ kind: "part", description: "x", code: "8708", qty: 100, unitPrice: 100, gstRate: 7 }, false)).toThrow();
  });

  it("validates HSN and GSTIN shapes", () => {
    expect(isValidHsn("8708")).toBe(true);
    expect(isValidHsn("87083000")).toBe(true);
    expect(isValidHsn("870")).toBe(false);
    expect(isValidGstin("27ABCDE1234F1Z5")).toBe(true);
    expect(isValidGstin("27ABCDE1234F1X5")).toBe(false);
  });

  it("numbers invoices by Indian financial year", () => {
    expect(financialYear(Date.UTC(2026, 2, 31, 12))).toBe("25-26");
    expect(financialYear(Date.UTC(2026, 3, 1, 12))).toBe("26-27");
    expect(invoiceNumber(42, Date.UTC(2026, 10, 25))).toBe("GP/26-27/00042");
    expect(invoiceNumber(42, Date.UTC(2026, 10, 25)).length).toBeLessThanOrEqual(16);
    expect(() => invoiceNumber(0, 0)).toThrow();
  });
});
