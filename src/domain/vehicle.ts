/**
 * Indian registration numbers: state code, RTO district, optional series letters, 1-4 digit number
 * (e.g. MH12AB1234, KA 05 MX 7, DL3CAB1234), plus Bharat series (22BH1234AA).
 * Stored upper-case without spaces or dashes.
 */
const STATE_RE = /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$/;
const BH_RE = /^\d{2}BH\d{4}[A-Z]{1,2}$/;

export function normalizeRegNo(input: string): string | null {
  const v = input.toUpperCase().replace(/[\s.-]/g, "");
  if (v.length < 4 || v.length > 11) return null;
  return STATE_RE.test(v) || BH_RE.test(v) ? v : null;
}

/** "MH12AB1234" -> "MH 12 AB 1234" for display. */
export function formatRegNo(reg: string): string {
  const bh = /^(\d{2})(BH)(\d{4})([A-Z]{1,2})$/.exec(reg);
  if (bh) return `${bh[1]} ${bh[2]} ${bh[3]} ${bh[4]}`;
  const m = /^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/.exec(reg);
  if (!m) return reg;
  return [m[1], m[2], m[3], m[4]].filter(Boolean).join(" ");
}

export const VEHICLE_KINDS = ["car", "bike"] as const;
export type VehicleKind = (typeof VEHICLE_KINDS)[number];

export const FUEL_LEVELS = ["empty", "quarter", "half", "three_quarter", "full"] as const;
export type FuelLevel = (typeof FUEL_LEVELS)[number];
export const FUEL_LABELS: Record<FuelLevel, string> = {
  empty: "Reserve",
  quarter: "1/4",
  half: "1/2",
  three_quarter: "3/4",
  full: "Full",
};

export const MAX_ODOMETER_KM = 2_000_000;
