import { and, desc, eq, inArray, ne } from "drizzle-orm";
import {
  daysUntil,
  dueState,
  formatDateIST,
  formatRegNo,
  projectedKm,
  REMINDER_STEPS,
  reminderToSend,
  type ReminderStep,
} from "@/domain";
import type { DB, Tx } from "../db/client";
import { bookings, campaigns, customers, orgs, outbox, serviceDues, vehicles } from "../db/schema";
import { appUrl } from "../env";
import { DESK, OWNER, type StaffCtx } from "./context";
import { addPublicCustomer, type ConsentInput } from "./customers";
import { notFound, StoreError } from "./errors";
import { newId, newToken } from "./ids";
import { requireRole } from "./jobs";
import { sendToCustomer } from "./messaging";

export const bookingLink = (slug: string, q: Record<string, string> = {}) => {
  const qs = new URLSearchParams(q).toString();
  return `${appUrl()}/b/${slug}${qs ? `?${qs}` : ""}`;
};

const reminderTemplate = (step: ReminderStep) => `service_due_${step}`;

/** Reminder messages in the outbox for these dues, by step. */
async function reminderLog(db: DB | Tx, orgId: string, dueIds: string[]) {
  if (dueIds.length === 0) return [];
  const rows = await db
    .select({ dueId: outbox.refId, template: outbox.template, status: outbox.status })
    .from(outbox)
    .where(and(eq(outbox.orgId, orgId), inArray(outbox.refId, dueIds), inArray(outbox.template, REMINDER_STEPS.map(reminderTemplate))));
  return rows.map((r) => ({
    dueId: r.dueId,
    step: REMINDER_STEPS.find((s) => reminderTemplate(s) === r.template) as ReminderStep,
    blocked: r.status === "blocked_no_consent",
  }));
}

/**
 * Steps with a message that was really prepared. The outbox is the proof, not the list saved on the due:
 * older versions also added steps there that were blocked for missing consent.
 */
const preparedSteps = (log: Awaited<ReturnType<typeof reminderLog>>, dueId: string): ReminderStep[] =>
  REMINDER_STEPS.filter((s) => log.some((m) => m.dueId === dueId && m.step === s && !m.blocked));

/** Open service dues with projected km and state, soonest first. */
export async function listDue(db: DB, orgId: string, now = Date.now()) {
  const rows = await db
    .select({
      id: serviceDues.id,
      dueAt: serviceDues.dueAt,
      dueKm: serviceDues.dueKm,
      basis: serviceDues.basis,
      status: serviceDues.status,
      regNo: vehicles.regNo,
      make: vehicles.make,
      model: vehicles.model,
      avgDailyKm: vehicles.avgDailyKm,
      lastOdometerKm: vehicles.lastOdometerKm,
      lastOdometerAt: vehicles.lastOdometerAt,
      customerId: customers.id,
      customerName: customers.name,
      phone: customers.phone,
      consentService: customers.consentService,
    })
    .from(serviceDues)
    .innerJoin(vehicles, eq(vehicles.id, serviceDues.vehicleId))
    .innerJoin(customers, eq(customers.id, serviceDues.customerId))
    .where(and(eq(serviceDues.orgId, orgId), ne(serviceDues.status, "done")))
    .orderBy(serviceDues.dueAt);
  const log = await reminderLog(db, orgId, rows.map((r) => r.id));
  return rows.map((r) => {
    const projected =
      r.lastOdometerKm !== null && r.lastOdometerAt
        ? projectedKm({ at: r.lastOdometerAt.getTime(), km: r.lastOdometerKm }, r.avgDailyKm ?? 30, now)
        : null;
    return {
      ...r,
      dueAt: r.dueAt.getTime(),
      lastOdometerAt: r.lastOdometerAt?.getTime() ?? null,
      remindersSent: preparedSteps(log, r.id),
      projectedKm: projected,
      state: dueState(r.dueAt.getTime(), now),
      daysLeft: daysUntil(r.dueAt.getTime(), now),
    };
  });
}

/**
 * Prepare due reminders (15 days before, 3 days before, overdue). Service-updates consent is required;
 * customers without it are counted as blocked and the step stays open, so it is prepared once they agree.
 * Safe to run repeatedly: each step is prepared once and a blocked step is logged once.
 */
export async function runReminders(db: DB, ctx: StaffCtx, now = Date.now()) {
  requireRole(ctx, DESK);
  const [org] = await db.select().from(orgs).where(eq(orgs.id, ctx.orgId));
  const due = await listDue(db, ctx.orgId, now);
  let sent = 0;
  let blocked = 0;
  for (const d of due.filter((x) => x.status === "open")) {
    const vname = `${[d.make, d.model].filter(Boolean).join(" ")} ${formatRegNo(d.regNo)}`;
    const result = await prepareReminder(db, ctx.orgId, d, org, vname, now);
    if (result === "blocked_no_consent") blocked += 1;
    else if (result) sent += 1;
  }
  return { sent, blocked };
}

/** Prepare the step that applies now for one due, with the due locked. Returns null when there is nothing to do. */
async function prepareReminder(
  db: DB,
  orgId: string,
  d: { id: string },
  org: { name: string; slug: string },
  vname: string,
  now: number,
) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(serviceDues)
      .where(and(eq(serviceDues.orgId, orgId), eq(serviceDues.id, d.id), eq(serviceDues.status, "open")))
      .for("update");
    if (!row) return null;
    const log = await reminderLog(tx, orgId, [row.id]);
    const prepared = preparedSteps(log, row.id);
    const dueAt = row.dueAt.getTime();
    const step = reminderToSend(dueAt, now, prepared);
    if (!step) return null;
    const [customer] = await tx
      .select({ consentService: customers.consentService })
      .from(customers)
      .where(and(eq(customers.orgId, orgId), eq(customers.id, row.customerId)));
    if (!customer.consentService && log.some((m) => m.step === step && m.blocked)) return "blocked_no_consent" as const;
    const when = step === "overdue" ? `was due on ${formatDateIST(dueAt)}` : `is due on ${formatDateIST(dueAt)} or at ${row.dueKm.toLocaleString("en-IN")} km`;
    const res = await sendToCustomer(tx, {
      orgId,
      customerId: row.customerId,
      category: "service",
      template: reminderTemplate(step),
      body: `${org.name}: service for your ${vname} ${when}. Book a slot here:`,
      link: bookingLink(org.slug, { due: row.id }),
      refId: row.id,
    });
    if (res.status === "simulated") {
      await tx
        .update(serviceDues)
        .set({ remindersSent: [...prepared, step] })
        .where(and(eq(serviceDues.orgId, orgId), eq(serviceDues.id, row.id)));
    }
    return res.status;
  });
}

/** Prepare an offer for every customer who opted in to marketing. Others are counted as skipped, not messaged. */
export async function sendOffer(db: DB, ctx: StaffCtx, input: { title: string; body: string }) {
  requireRole(ctx, OWNER);
  const [org] = await db.select().from(orgs).where(eq(orgs.id, ctx.orgId));
  const all = await db.select().from(customers).where(eq(customers.orgId, ctx.orgId));
  const optedIn = all.filter((c) => c.consentMarketing);
  const id = newId();
  const token = newToken();
  const link = bookingLink(org.slug, { c: token });
  // Nothing reads replies, so the way out is the choice on the status page or a call to a person.
  const optOut = `To stop offers, untick Offers on your job status page${org.phone ? ` or call ${org.phone}` : ""}.`;
  for (const c of optedIn) {
    await sendToCustomer(db, {
      orgId: ctx.orgId,
      customerId: c.id,
      category: "marketing",
      template: "offer",
      body: `${org.name}: ${input.title}. ${input.body} ${optOut} Book:`,
      link,
      refId: id,
    });
  }
  await db.insert(campaigns).values({
    id,
    orgId: ctx.orgId,
    kind: "offer",
    title: input.title,
    body: input.body,
    token,
    sent: optedIn.length,
    skipped: all.length - optedIn.length,
  });
  return { id, sent: optedIn.length, skipped: all.length - optedIn.length };
}

/**
 * Public booking from the counter QR, a reminder link or an offer link. Captures phone with consent.
 * A phone that is already saved keeps its name and consent, and the answer is the same for every phone.
 */
export async function createBooking(
  db: DB,
  slug: string,
  input: {
    phone: string;
    name: string;
    regNo: string;
    preferredDate: string;
    note: string;
    consent: ConsentInput;
    dueId?: string;
    campaignToken?: string;
  },
) {
  const [org] = await db.select().from(orgs).where(eq(orgs.slug, slug));
  if (!org) throw notFound("Garage");
  return db.transaction(async (tx) => {
    const customer = await addPublicCustomer(tx, org.id, input, "qr_page");
    let source = "qr";
    let serviceDueId: string | null = null;
    if (input.dueId) {
      const [d] = await tx.select().from(serviceDues).where(and(eq(serviceDues.orgId, org.id), eq(serviceDues.id, input.dueId)));
      if (d) {
        source = "reminder";
        serviceDueId = d.id;
        // Only an open due: an old link must not bring back a service that is already done.
        await tx.update(serviceDues).set({ status: "booked" }).where(and(eq(serviceDues.id, d.id), eq(serviceDues.status, "open")));
      }
    } else if (input.campaignToken) {
      const [c] = await tx.select().from(campaigns).where(and(eq(campaigns.orgId, org.id), eq(campaigns.token, input.campaignToken)));
      if (c) source = `offer:${c.id}`;
    }
    const id = newId();
    await tx.insert(bookings).values({
      id,
      orgId: org.id,
      customerId: customer.id,
      regNo: input.regNo,
      preferredDate: input.preferredDate,
      note: input.note,
      source,
      serviceDueId,
    });
    await sendToCustomer(tx, {
      orgId: org.id,
      customerId: customer.id,
      category: "service",
      template: "booking_received",
      body: `${org.name}: we got your service request for ${formatRegNo(input.regNo)} on ${input.preferredDate}. The garage will check the date.`,
      refId: id,
    });
    return { id };
  });
}

export async function listBookings(db: DB, ctx: StaffCtx) {
  return db
    .select({
      id: bookings.id,
      regNo: bookings.regNo,
      preferredDate: bookings.preferredDate,
      note: bookings.note,
      source: bookings.source,
      status: bookings.status,
      createdAt: bookings.createdAt,
      customerName: customers.name,
      phone: customers.phone,
    })
    .from(bookings)
    .innerJoin(customers, eq(customers.id, bookings.customerId))
    .where(eq(bookings.orgId, ctx.orgId))
    .orderBy(desc(bookings.createdAt));
}

export const BOOKING_STATUSES = ["new", "confirmed", "cancelled", "arrived"] as const;

export async function updateBooking(db: DB, ctx: StaffCtx, id: string, status: (typeof BOOKING_STATUSES)[number]) {
  requireRole(ctx, DESK);
  return db.transaction(async (tx) => {
    const [b] = await tx.select().from(bookings).where(and(eq(bookings.orgId, ctx.orgId), eq(bookings.id, id))).for("update");
    if (!b) throw notFound("Booking");
    if (b.status === "cancelled") throw new StoreError(409, "Booking is cancelled");
    if (b.status === status) return { ok: true };
    await tx.update(bookings).set({ status }).where(eq(bookings.id, id));
    if (status === "confirmed") {
      const [org] = await tx.select().from(orgs).where(eq(orgs.id, ctx.orgId));
      await sendToCustomer(tx, {
        orgId: ctx.orgId,
        customerId: b.customerId,
        category: "service",
        template: "booking_confirmed",
        body: `${org.name}: your service for ${formatRegNo(b.regNo)} is confirmed for ${b.preferredDate}. See you!`,
        refId: id,
      });
    }
    return { ok: true };
  });
}

export async function listCampaigns(db: DB, orgId: string) {
  const rows = await db.select().from(campaigns).where(eq(campaigns.orgId, orgId)).orderBy(desc(campaigns.createdAt));
  const bk = await db.select({ source: bookings.source }).from(bookings).where(eq(bookings.orgId, orgId));
  return rows.map((c) => ({ ...c, bookings: bk.filter((b) => b.source === `offer:${c.id}`).length }));
}

export async function listOutbox(db: DB, ctx: StaffCtx, limit = 100) {
  return db.select().from(outbox).where(eq(outbox.orgId, ctx.orgId)).orderBy(desc(outbox.createdAt)).limit(limit);
}
