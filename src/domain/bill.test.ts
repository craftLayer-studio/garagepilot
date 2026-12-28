import { describe, expect, it } from "vitest";
import { billTitle, chargedGstRate, isGstRegistered, isTaxInvoice, paymentState, plainLine } from "./bill";
import { taxLine } from "./gst";

const line = (gstRate: number) => taxLine({ kind: "labour", description: "Service", code: "998714", qty: 100, unitPrice: 100_000, gstRate }, false);

describe("bill", () => {
  it("charges GST only with a valid GSTIN on file", () => {
    expect(isGstRegistered("27ABCDE1234F1Z5")).toBe(true);
    expect(isGstRegistered(null)).toBe(false);
    expect(isGstRegistered("")).toBe(false);
    expect(isGstRegistered("27ABC")).toBe(false);
    expect(chargedGstRate(18, true)).toBe(18);
    expect(chargedGstRate(18, false)).toBe(0);
  });

  it("calls the paper a tax invoice only when a registered garage charged GST on it", () => {
    expect(isTaxInvoice("27ABCDE1234F1Z5", [line(18)])).toBe(true);
    expect(isTaxInvoice(null, [line(18)])).toBe(false);
    // Issued before the garage had a GSTIN: it stays a plain bill.
    expect(isTaxInvoice("27ABCDE1234F1Z5", [line(0)])).toBe(false);
    expect(billTitle(true)).toBe("Tax invoice");
    expect(billTitle(false)).toBe("Bill");
  });

  it("shows plain bill lines at the amount that was charged", () => {
    expect(plainLine(line(0))).toEqual({ unitPrice: 100_000, amount: 100_000 });
    expect(plainLine(line(18))).toEqual({ unitPrice: 118_000, amount: 118_000 });
  });

  it("knows a zero bill has nothing to pay, whatever status was stored", () => {
    expect(paymentState({ grandTotal: 0, paid: 0 })).toBe("nothing_to_pay");
    expect(paymentState({ grandTotal: 100, paid: 0 })).toBe("unpaid");
    expect(paymentState({ grandTotal: 100, paid: 40 })).toBe("partial");
    expect(paymentState({ grandTotal: 100, paid: 100 })).toBe("paid");
  });
});
