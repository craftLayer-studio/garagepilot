import { and, desc, eq } from "drizzle-orm";
import { CONSENT_NOTICE_VERSION, type ConsentChannel, type ConsentPurpose } from "@/domain";
import type { DB, Tx } from "../db/client";
import { consentRecords, customers, vehicles } from "../db/schema";
import type { StaffCtx } from "./context";
import { notFound } from "./errors";
import { newId } from "./ids";

export interface ConsentInput {
  service_updates?: boolean;
  marketing?: boolean;
}

/** Record consent changes (only when they differ from the current state) and update the customer. */
export async function applyConsent(
  db: DB | Tx,
  orgId: string,
  customerId: string,
  consent: ConsentInput,
  channel: ConsentChannel,
): Promise<void> {
  const [c] = await db.select().from(customers).where(and(eq(customers.orgId, orgId), eq(customers.id, customerId)));
  if (!c) throw notFound("Customer");
  const current: Record<ConsentPurpose, boolean> = { service_updates: c.consentService, marketing: c.consentMarketing };
  const changes = (Object.keys(consent) as ConsentPurpose[]).filter(
    (p) => typeof consent[p] === "boolean" && consent[p] !== current[p],
  );
  if (changes.length === 0) return;
  for (const purpose of changes) {
    await db.insert(consentRecords).values({
      id: newId(),
      orgId,
      customerId,
      purpose,
      granted: consent[purpose] as boolean,
      noticeVersion: CONSENT_NOTICE_VERSION,
      channel,
    });
  }
  await db
    .update(customers)
    .set({
      consentService: consent.service_updates ?? c.consentService,
      consentMarketing: consent.marketing ?? c.consentMarketing,
    })
    .where(and(eq(customers.orgId, orgId), eq(customers.id, customerId)));
}

/** Find a customer by phone in an org, or create one. Updates the name if a new one is given. */
export async function upsertCustomer(
  db: DB | Tx,
  orgId: string,
  input: { phone: string; name: string },
): Promise<typeof customers.$inferSelect> {
  const [existing] = await db
    .select()
    .from(customers)
    .where(and(eq(customers.orgId, orgId), eq(customers.phone, input.phone)));
  if (existing) {
    if (input.name && input.name !== existing.name) {
      await db.update(customers).set({ name: input.name }).where(eq(customers.id, existing.id));
      return { ...existing, name: input.name };
    }
    return existing;
  }
  const row = { id: newId(), orgId, phone: input.phone, name: input.name || "Customer" };
  await db.insert(customers).values(row);
  const [created] = await db.select().from(customers).where(eq(customers.id, row.id));
  return created;
}

/**
 * Customer for a public form. A new phone becomes a new customer with the typed name and consent. A phone
 * that is already saved proves nothing about who typed it, so its name and consent stay as they are.
 */
export async function addPublicCustomer(
  tx: Tx,
  orgId: string,
  input: { phone: string; name: string; consent: ConsentInput },
  channel: ConsentChannel,
): Promise<{ id: string }> {
  const [created] = await tx
    .insert(customers)
    .values({ id: newId(), orgId, phone: input.phone, name: input.name || "Customer" })
    .onConflictDoNothing({ target: [customers.orgId, customers.phone] })
    .returning({ id: customers.id });
  if (created) {
    await applyConsent(tx, orgId, created.id, input.consent, channel);
    return created;
  }
  const [saved] = await tx.select({ id: customers.id }).from(customers).where(and(eq(customers.orgId, orgId), eq(customers.phone, input.phone)));
  return saved;
}

/** Customer CRM list with vehicles and consent. */
export async function listCustomers(db: DB, ctx: StaffCtx) {
  const rows = await db.select().from(customers).where(eq(customers.orgId, ctx.orgId)).orderBy(desc(customers.createdAt));
  const vs = await db.select().from(vehicles).where(eq(vehicles.orgId, ctx.orgId));
  return rows.map((c) => ({
    ...c,
    vehicles: vs.filter((v) => v.customerId === c.id).map((v) => ({ id: v.id, regNo: v.regNo, make: v.make, model: v.model })),
  }));
}

/** Look up a vehicle (and its owner) by registration number, for the check-in form. */
export async function lookupVehicle(db: DB, ctx: StaffCtx, regNo: string) {
  const [v] = await db.select().from(vehicles).where(and(eq(vehicles.orgId, ctx.orgId), eq(vehicles.regNo, regNo)));
  if (!v) return null;
  const [c] = await db.select().from(customers).where(and(eq(customers.orgId, ctx.orgId), eq(customers.id, v.customerId)));
  return { vehicle: v, customer: c ?? null };
}
