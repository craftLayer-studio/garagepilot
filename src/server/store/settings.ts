import { and, asc, eq } from "drizzle-orm";
import { isValidGstin, isValidVpa } from "@/domain";
import type { DB } from "../db/client";
import { bays, jobCards, orgs, staff } from "../db/schema";
import { OWNER, type StaffCtx } from "./context";
import { StoreError } from "./errors";
import { newId } from "./ids";
import { requireRole } from "./jobs";

export async function getSettings(db: DB, ctx: StaffCtx) {
  const [org] = await db.select().from(orgs).where(eq(orgs.id, ctx.orgId));
  const bayRows = await db.select().from(bays).where(eq(bays.orgId, ctx.orgId)).orderBy(asc(bays.position));
  const team = await db.select().from(staff).where(eq(staff.orgId, ctx.orgId)).orderBy(asc(staff.name));
  return { org, bays: bayRows, team };
}

export interface SettingsInput {
  name: string;
  address: string;
  city: string;
  phone: string;
  gstin: string | null;
  upiVpa: string | null;
  serviceIntervalKm: number;
  serviceIntervalMonths: number;
}

export async function updateSettings(db: DB, ctx: StaffCtx, input: SettingsInput) {
  requireRole(ctx, OWNER);
  if (input.gstin && !isValidGstin(input.gstin)) throw new StoreError(400, "GSTIN format looks wrong");
  if (input.upiVpa && !isValidVpa(input.upiVpa)) throw new StoreError(400, "UPI ID format looks wrong (name@bank)");
  if (input.serviceIntervalKm < 500 || input.serviceIntervalKm > 50000) throw new StoreError(400, "Service interval km must be 500 to 50,000");
  if (input.serviceIntervalMonths < 1 || input.serviceIntervalMonths > 36) throw new StoreError(400, "Service interval months must be 1 to 36");
  const stateCode = input.gstin ? input.gstin.slice(0, 2) : undefined;
  await db
    .update(orgs)
    .set({ ...input, ...(stateCode ? { stateCode } : {}) })
    .where(eq(orgs.id, ctx.orgId));
  return { ok: true };
}

export async function addBay(db: DB, ctx: StaffCtx, name: string) {
  requireRole(ctx, OWNER);
  const existing = await db.select().from(bays).where(eq(bays.orgId, ctx.orgId));
  if (existing.length >= 30) throw new StoreError(400, "Up to 30 bays");
  const id = newId();
  await db.insert(bays).values({ id, orgId: ctx.orgId, name, position: existing.length });
  return { id };
}

export async function removeBay(db: DB, ctx: StaffCtx, id: string) {
  requireRole(ctx, OWNER);
  const [inUse] = await db
    .select({ id: jobCards.id })
    .from(jobCards)
    .where(and(eq(jobCards.orgId, ctx.orgId), eq(jobCards.bayId, id)));
  if (inUse) throw new StoreError(409, "Bay is in use");
  await db.delete(bays).where(and(eq(bays.orgId, ctx.orgId), eq(bays.id, id)));
  return { ok: true };
}
