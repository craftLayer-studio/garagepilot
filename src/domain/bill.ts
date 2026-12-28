import { isValidGstin, type TaxedLine } from "./gst";
import type { Paise } from "./money";

/** A garage may charge GST only with a valid GSTIN on file. */
export function isGstRegistered(gstin: string | null): boolean {
  return gstin !== null && isValidGstin(gstin);
}

/** GST rate really charged on a line: the saved rate for a registered garage, otherwise none. */
export function chargedGstRate(gstRate: number, registered: boolean): number {
  return registered ? gstRate : 0;
}

/**
 * Whether the paper for these lines is a tax invoice. A bill issued without GST stays a plain bill,
 * also when the garage gets a GSTIN later.
 */
export function isTaxInvoice(gstin: string | null, lines: Pick<TaxedLine, "gstRate">[]): boolean {
  return isGstRegistered(gstin) && lines.some((l) => l.gstRate > 0);
}

export function billTitle(taxInvoice: boolean): string {
  return taxInvoice ? "Tax invoice" : "Bill";
}

/** Price and amount of a line on a plain bill: what was charged, with no tax shown apart. */
export function plainLine(line: Pick<TaxedLine, "qty" | "unitPrice" | "taxable" | "total">): { unitPrice: Paise; amount: Paise } {
  const unitPrice = line.total === line.taxable ? line.unitPrice : Math.round((line.total * 100) / line.qty);
  return { unitPrice, amount: line.total };
}

export type PaymentState = "nothing_to_pay" | "unpaid" | "partial" | "paid";

export const PAYMENT_STATE_LABELS: Record<PaymentState, string> = {
  nothing_to_pay: "Nothing to pay",
  unpaid: "Unpaid",
  partial: "Part paid",
  paid: "Paid",
};

/** Payment state from the amounts, so a ₹0 bill never waits for a payment. */
export function paymentState(bill: { grandTotal: Paise; paid: Paise }): PaymentState {
  if (bill.grandTotal <= 0) return "nothing_to_pay";
  if (bill.paid >= bill.grandTotal) return "paid";
  return bill.paid > 0 ? "partial" : "unpaid";
}
