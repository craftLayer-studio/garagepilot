/**
 * Quantities are stored as integer hundredths (350 = 3.5 litres) so that money maths stays in integers.
 */
export type Qty100 = number;

export function parseQty(input: string | number): Qty100 | null {
  const n = typeof input === "number" ? input : Number(String(input).trim());
  if (!Number.isFinite(n) || n <= 0 || n > 10_000) return null;
  const q = Math.round(n * 100);
  if (Math.abs(q - n * 100) > 1e-6) return null; // more than two decimals
  return q;
}

export function formatQty(q: Qty100): string {
  return q % 100 === 0 ? String(q / 100) : (q / 100).toFixed(2).replace(/0$/, "");
}

/** unit price (paise) x quantity, rounded half-up to the paisa. */
export function lineAmount(unitPrice: number, qty: Qty100): number {
  return Math.round((unitPrice * qty) / 100);
}
