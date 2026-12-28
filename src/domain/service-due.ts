import { addMonths, DAY_MS } from "./time";
import type { VehicleKind } from "./vehicle";

export interface ServiceInterval {
  km: number;
  months: number;
}

export const DEFAULT_INTERVALS: Record<VehicleKind, ServiceInterval> = {
  car: { km: 10_000, months: 12 },
  bike: { km: 3_000, months: 3 },
};

/**
 * Service interval for one vehicle. The garage setting is meant for cars; a bike never waits longer
 * than the bike default, but a garage that set something shorter keeps it.
 */
export function serviceInterval(kind: VehicleKind, garage: ServiceInterval): ServiceInterval {
  if (kind !== "bike") return garage;
  const bike = DEFAULT_INTERVALS.bike;
  return { km: Math.min(garage.km, bike.km), months: Math.min(garage.months, bike.months) };
}

/** Fallback when a vehicle has only one odometer reading. */
export const DEFAULT_DAILY_KM: Record<VehicleKind, number> = { car: 30, bike: 25 };

export interface OdometerReading {
  at: number;
  km: number;
}

/**
 * Average kilometres per day from the earliest and latest readings. Needs at least 7 days between
 * them to be meaningful; otherwise returns the fallback. Clamped to 1..500 km/day.
 */
export function averageDailyKm(readings: OdometerReading[], fallback: number): number {
  if (readings.length < 2) return fallback;
  const sorted = [...readings].sort((a, b) => a.at - b.at);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const days = (last.at - first.at) / DAY_MS;
  const km = last.km - first.km;
  if (days < 7 || km <= 0) return fallback;
  return Math.min(500, Math.max(1, Math.round(km / days)));
}

export interface ServiceDue {
  dueKm: number;
  dueAt: number;
  /** Which limit comes first. */
  basis: "km" | "date";
}

/**
 * Next service is due at whichever comes first: the calendar interval, or the day the vehicle is
 * expected to cover the km interval at its average daily km.
 */
export function nextServiceDue(p: {
  serviceAt: number;
  odometerKm: number;
  interval: ServiceInterval;
  avgDailyKm: number;
}): ServiceDue {
  const dueKm = p.odometerKm + p.interval.km;
  const byDate = addMonths(p.serviceAt, p.interval.months);
  const byKm = p.serviceAt + Math.ceil(p.interval.km / Math.max(1, p.avgDailyKm)) * DAY_MS;
  return byKm < byDate ? { dueKm, dueAt: byKm, basis: "km" } : { dueKm, dueAt: byDate, basis: "date" };
}

/** Expected odometer today, from the last reading and average daily km. */
export function projectedKm(last: OdometerReading, avgDailyKm: number, now: number): number {
  return last.km + Math.max(0, Math.floor((now - last.at) / DAY_MS)) * avgDailyKm;
}

export type ReminderStep = "15d" | "3d" | "overdue";
export const REMINDER_STEPS: ReminderStep[] = ["15d", "3d", "overdue"];

export type DueState = "later" | "due_soon" | "due_now" | "overdue";

export function dueState(dueAt: number, now: number): DueState {
  const days = (dueAt - now) / DAY_MS;
  if (days < 0) return "overdue";
  if (days <= 3) return "due_now";
  if (days <= 15) return "due_soon";
  return "later";
}

/**
 * The reminder to send now, if any: 15 days before, 3 days before, and once when overdue.
 * Only the latest applicable step is sent, so a late start does not send three messages at once.
 */
export function reminderToSend(dueAt: number, now: number, sent: ReminderStep[]): ReminderStep | null {
  const state = dueState(dueAt, now);
  const step: ReminderStep | null =
    state === "overdue" ? "overdue" : state === "due_now" ? "3d" : state === "due_soon" ? "15d" : null;
  if (!step) return null;
  const idx = REMINDER_STEPS.indexOf(step);
  if (sent.some((s) => REMINDER_STEPS.indexOf(s) >= idx)) return null;
  return step;
}

export function daysUntil(dueAt: number, now: number): number {
  return Math.ceil((dueAt - now) / DAY_MS);
}
