import type { Paise } from "./money";
import { lineAmount, type Qty100 } from "./quantity";

export const LINE_STATUSES = ["proposed", "approved", "declined"] as const;
export type LineStatus = (typeof LINE_STATUSES)[number];
export type CustomerDecision = "approved" | "declined";

export interface EstimateLineLike {
  status: LineStatus;
  qty: Qty100;
  unitPrice: Paise;
  gstRate: number;
}

/** Amount of a line including GST (intra-state, rounded per component like the invoice). */
export function lineGross(line: Pick<EstimateLineLike, "qty" | "unitPrice" | "gstRate">): Paise {
  const taxable = lineAmount(line.unitPrice, line.qty);
  return taxable + 2 * Math.round((taxable * line.gstRate) / 200);
}

export interface EstimateSummary {
  proposed: number;
  approved: number;
  declined: number;
  totalQuoted: Paise;
  totalApproved: Paise;
  totalDeclined: Paise;
  /** True when there is at least one line and none is still waiting for the customer. */
  allDecided: boolean;
}

export function summarizeEstimate(lines: EstimateLineLike[]): EstimateSummary {
  const s: EstimateSummary = {
    proposed: 0,
    approved: 0,
    declined: 0,
    totalQuoted: 0,
    totalApproved: 0,
    totalDeclined: 0,
    allDecided: false,
  };
  for (const l of lines) {
    const g = lineGross(l);
    s.totalQuoted += g;
    s[l.status] += 1;
    if (l.status === "approved") s.totalApproved += g;
    if (l.status === "declined") s.totalDeclined += g;
  }
  s.allDecided = lines.length > 0 && s.proposed === 0;
  return s;
}

/**
 * Whether a customer may still change a line. Decisions are open until the job is invoiced;
 * after that the invoice is the record.
 */
export function canDecide(invoiced: boolean): boolean {
  return !invoiced;
}
