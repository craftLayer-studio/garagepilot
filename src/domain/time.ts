/** India Standard Time is UTC+5:30 all year (no daylight saving). */
export const IST_OFFSET_MINUTES = 330;
export const DAY_MS = 86_400_000;

/** Epoch ms of the most recent midnight in IST. */
export function startOfDayIST(now: number): number {
  const offsetMs = IST_OFFSET_MINUTES * 60_000;
  return Math.floor((now + offsetMs) / DAY_MS) * DAY_MS - offsetMs;
}

/** Epoch ms of midnight IST on the 1st of the current month. */
export function startOfMonthIST(now: number): number {
  const offsetMs = IST_OFFSET_MINUTES * 60_000;
  const d = new Date(now + offsetMs);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - offsetMs;
}

/** Add calendar months in UTC, clamping the day (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(at: number, months: number): number {
  const d = new Date(at);
  const day = d.getUTCDate();
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1, d.getUTCHours(), d.getUTCMinutes()));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.getTime();
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

/** "25 Nov 2026" in IST. */
export function formatDateIST(at: number | Date): string {
  return dateFmt.format(at);
}

/** "25 Nov, 3:40 pm" in IST. */
export function formatDateTimeIST(at: number | Date): string {
  return dateTimeFmt.format(at);
}
