import { describe, expect, it } from "vitest";
import { currentConsent, maySend } from "./consent";
import { lineGross, summarizeEstimate } from "./estimate";
import { deductStock, isLowStock, marginPercent, partMargin } from "./inventory";
import { formatPhone, maskPhone, normalizeIndianPhone } from "./phone";
import { formatQty, lineAmount, parseQty } from "./quantity";
import { buildReport } from "./report";
import { addMonths, startOfDayIST, startOfMonthIST } from "./time";
import { formatRegNo, normalizeRegNo } from "./vehicle";

describe("phone", () => {
  it("normalises Indian mobiles to E.164", () => {
    expect(normalizeIndianPhone("98765 43210")).toBe("+919876543210");
    expect(normalizeIndianPhone("+91-98765-43210")).toBe("+919876543210");
    expect(normalizeIndianPhone("098765 43210")).toBe("+919876543210");
    expect(normalizeIndianPhone("919876543210")).toBe("+919876543210");
    expect(normalizeIndianPhone("12345 67890")).toBeNull();
    expect(normalizeIndianPhone("98765")).toBeNull();
    expect(formatPhone("+919876543210")).toBe("+91 98765 43210");
    expect(maskPhone("+919876543210")).toMatch(/3210$/);
  });
});

describe("vehicle registration", () => {
  it("normalises and formats", () => {
    expect(normalizeRegNo("mh 12 ab 1234")).toBe("MH12AB1234");
    expect(normalizeRegNo("KA-05-MX-7")).toBe("KA05MX7");
    expect(normalizeRegNo("22 BH 1234 AA")).toBe("22BH1234AA");
    expect(normalizeRegNo("HELLO")).toBeNull();
    expect(formatRegNo("MH12AB1234")).toBe("MH 12 AB 1234");
    expect(formatRegNo("22BH1234AA")).toBe("22 BH 1234 AA");
  });
});

describe("quantity", () => {
  it("parses up to two decimals", () => {
    expect(parseQty("3.5")).toBe(350);
    expect(parseQty(2)).toBe(200);
    expect(parseQty("1.234")).toBeNull();
    expect(parseQty("0")).toBeNull();
    expect(formatQty(350)).toBe("3.5");
    expect(formatQty(125)).toBe("1.25");
    expect(lineAmount(54999, 350)).toBe(192497);
  });
});

describe("estimate", () => {
  it("summarises line decisions", () => {
    const s = summarizeEstimate([
      { status: "approved", qty: 100, unitPrice: 10000, gstRate: 18 },
      { status: "declined", qty: 100, unitPrice: 20000, gstRate: 18 },
      { status: "proposed", qty: 200, unitPrice: 5000, gstRate: 18 },
    ]);
    expect(s.totalApproved).toBe(11800);
    expect(s.totalDeclined).toBe(23600);
    expect(s.totalQuoted).toBe(11800 + 23600 + 11800);
    expect(s.allDecided).toBe(false);
    expect(summarizeEstimate([]).allDecided).toBe(false);
    expect(lineGross({ qty: 100, unitPrice: 100, gstRate: 18 })).toBe(118);
  });
});

describe("inventory", () => {
  it("deducts stock and refuses to go negative", () => {
    expect(deductStock(500, 200, "Oil")).toBe(300);
    expect(() => deductStock(100, 200, "Oil")).toThrow(/Not enough stock/);
    expect(() => deductStock(100, 0, "Oil")).toThrow();
    expect(isLowStock(200, 200)).toBe(true);
    expect(partMargin(50000, 35000, 200)).toBe(30000);
    expect(marginPercent(50000, 35000)).toBe(30);
  });
});

describe("consent", () => {
  it("uses the latest event per purpose and defaults to no", () => {
    expect(currentConsent([])).toEqual({ service_updates: false, marketing: false });
    const c = currentConsent([
      { purpose: "marketing", granted: true, at: 1 },
      { purpose: "service_updates", granted: true, at: 1 },
      { purpose: "marketing", granted: false, at: 2 },
    ]);
    expect(c).toEqual({ service_updates: true, marketing: false });
    expect(maySend("service", c)).toBe(true);
    expect(maySend("marketing", c)).toBe(false);
  });
});

describe("time", () => {
  it("computes IST day and month starts", () => {
    const at = Date.UTC(2026, 10, 25, 20, 0); // 26 Nov 01:30 IST
    expect(startOfDayIST(at)).toBe(Date.UTC(2026, 10, 25, 18, 30));
    expect(startOfMonthIST(at)).toBe(Date.UTC(2026, 9, 31, 18, 30));
    expect(new Date(addMonths(Date.UTC(2026, 0, 31), 1)).getUTCDate()).toBe(28);
  });
});

describe("report", () => {
  it("aggregates revenue, margin and stages", () => {
    const r = buildReport(
      {
        jobs: [{ stage: "in_repair" }, { stage: "delivered" }, { stage: "in_repair" }],
        invoices: [
          { issuedAt: 10, grandTotal: 100000, partsTaxable: 60000, labourTaxable: 25000 },
          { issuedAt: 1, grandTotal: 50000, partsTaxable: 0, labourTaxable: 42000 },
        ],
        partSales: [{ at: 10, revenue: 60000, cost: 42000 }],
        payments: [{ at: 10, amount: 40000, mode: "cash" }],
      },
      5,
    );
    expect(r.jobsByStage.in_repair).toBe(2);
    expect(r.openJobs).toBe(2);
    expect(r.revenue).toBe(100000);
    expect(r.partsMargin).toBe(18000);
    expect(r.partsMarginPct).toBe(30);
    expect(r.outstanding).toBe(60000);
    expect(r.averageOrderValue).toBe(100000);
  });
});
