import { assertPaise, type Paise } from "./money";
import { lineAmount, type Qty100 } from "./quantity";

/** SAC for maintenance and repair services of motor vehicles. */
export const LABOUR_SAC = "998714";
export const DEFAULT_LABOUR_GST_RATE = 18;
export const GST_RATES = [0, 5, 12, 18, 28, 40] as const;

export type LineKind = "part" | "labour";

export interface TaxableLine {
  kind: LineKind;
  description: string;
  /** HSN for parts, SAC for labour. */
  code: string;
  qty: Qty100;
  /** Price per unit before GST, in paise. */
  unitPrice: Paise;
  /** GST rate in percent. */
  gstRate: number;
}

export interface TaxedLine extends TaxableLine {
  taxable: Paise;
  cgst: Paise;
  sgst: Paise;
  igst: Paise;
  total: Paise;
}

export interface InvoiceTotals {
  lines: TaxedLine[];
  partsTaxable: Paise;
  labourTaxable: Paise;
  taxable: Paise;
  cgst: Paise;
  sgst: Paise;
  igst: Paise;
  total: Paise;
  /** Total rounded to the nearest rupee, as printed on the invoice. */
  grandTotal: Paise;
  roundOff: Paise;
}

export function isValidHsn(code: string): boolean {
  return /^\d{4}(\d{2}){0,2}$/.test(code);
}

export function isValidGstRate(rate: number): boolean {
  return (GST_RATES as readonly number[]).includes(rate);
}

/** Basic GSTIN shape: 2-digit state, PAN (5 letters, 4 digits, letter), entity code, Z, check char. */
export function isValidGstin(gstin: string): boolean {
  return /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin);
}

/**
 * Tax one line. Intra-state supply splits GST into equal CGST and SGST halves; inter-state supply
 * charges IGST. Each component is rounded half-up to the paisa.
 */
export function taxLine(line: TaxableLine, interState: boolean): TaxedLine {
  assertPaise(line.unitPrice, "unit price");
  if (!isValidGstRate(line.gstRate)) throw new Error(`Unsupported GST rate ${line.gstRate}%`);
  const taxable = lineAmount(line.unitPrice, line.qty);
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  if (interState) {
    igst = Math.round((taxable * line.gstRate) / 100);
  } else {
    cgst = Math.round((taxable * line.gstRate) / 200);
    sgst = cgst;
  }
  return { ...line, taxable, cgst, sgst, igst, total: taxable + cgst + sgst + igst };
}

export function computeInvoice(lines: TaxableLine[], interState = false): InvoiceTotals {
  const taxed = lines.map((l) => taxLine(l, interState));
  const sum = (f: (l: TaxedLine) => number, only?: LineKind) =>
    taxed.filter((l) => !only || l.kind === only).reduce((a, l) => a + f(l), 0);
  const total = sum((l) => l.total);
  const grandTotal = Math.round(total / 100) * 100;
  return {
    lines: taxed,
    partsTaxable: sum((l) => l.taxable, "part"),
    labourTaxable: sum((l) => l.taxable, "labour"),
    taxable: sum((l) => l.taxable),
    cgst: sum((l) => l.cgst),
    sgst: sum((l) => l.sgst),
    igst: sum((l) => l.igst),
    total,
    grandTotal,
    roundOff: grandTotal - total,
  };
}

/** Indian financial year label for a timestamp: April to March, e.g. "26-27". */
export function financialYear(at: number): string {
  const d = new Date(at + 330 * 60_000);
  const y = d.getUTCFullYear();
  const start = d.getUTCMonth() >= 3 ? y : y - 1;
  return `${String(start % 100).padStart(2, "0")}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** GST invoice serial, at most 16 characters: "GP/26-27/00042". */
export function invoiceNumber(seq: number, at: number): string {
  if (!Number.isInteger(seq) || seq < 1 || seq > 99999) throw new Error("Invoice sequence out of range");
  return `GP/${financialYear(at)}/${String(seq).padStart(5, "0")}`;
}
