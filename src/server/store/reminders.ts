import { and, desc, eq, ne } from "drizzle-orm";
import {
  daysUntil,
  dueState,
  formatDateIST,
  formatRegNo,
  projectedKm,
  reminderToSend,
  type ConsentChannel,
  type ReminderStep,
} from "@/domain";
import type { DB } from "../db/client";
import { bookings, campaigns, customers, orgs, outbox, serviceDues, vehicles } from "../db/schema";
import { appUrl } from "../env";
import { DESK, OWNER, type StaffCtx } from "./context";
import { applyConsent, upsertCustomer, type ConsentInput } from "./customers";
import { notFound, StoreError } from "./errors";
import { newId, newToken } from "./ids";
import { requireRole } from "./jobs";
import { sendToCustomer } from "./messaging";

export const bookingLink = (slug: string, q: Record<string, string> = {}) => {
  const qs = new URLSearchParams(q).toString();
  return `${appUrl()}/b/${slug}${qs ? `?${qs}` : ""}`;
};

/** Open service dues with projected km and state, soonest first. */
export async function listDue(db: DB, orgId: string, now = Date.now()) {
  const rows = await db
    .select({
      id: serviceDues.id,
      dueAt: serviceDues.dueAt,
      dueKm: serviceDues.dueKm,
      basis: serviceDues.basis,
      remindersSent: serviceDues.remindersSent,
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
  return rows.map((r) => {
    const projected =
      r.lastOdometerKm !== null && r.lastOdometerAt
        ? projectedKm({ at: r.lastOdometerAt.getTime(), km: r.lastOdometerKm }, r.avgDailyKm ?? 30, now)
        : null;
    return {
      ...r,
      dueAt: r.dueAt.getTime(),
      lastOdometerAt: r.lastOdometerAt?.getTime() ?? null,
      projectedKm: projected,
      state: dueState(r.dueAt.getTime(), now),
      daysLeft: daysUntil(r.dueAt.getTime(), now),
    };
  });
}

/**
 * Send due reminders (15 days before, 3 days before, overdue). Service-updates consent is required;
 * customers without it are counted as skipped. Safe to run repeatedly: each step is sent once.
 */
export async function runReminders(db: DB, ctx: StaffCtx, now = Date.now()) {
  requireRole(ctx, DESK);
  const [org] = await db.select().from(orgs).where(eq(orgs.id, ctx.orgId));
  const due = await listDue(db, ctx.orgId, now);
  let sent = 0;
  let blocked = 0;
  for (const d of due.filter((x) => x.status === "open")) {
    const step = reminderToSend(d.dueAt, now, d.remindersSent as ReminderStep[]);
    if (!step) continue;
    const vname = `${[d.make, d.model].filter(Boolean).join(" ")} ${formatRegNo(d.regNo)}`;
    const when = step === "overdue" ? `was due on ${formatDateIST(d.dueAt)}` : `is due on ${formatDateIST(d.dueAt)} or at ${d.dueKm.toLocaleString("en-IN")} km`;
    const res = await sendToCustomer(db, {
      orgId: ctx.orgId,
      customerId: d.customerId,
      category: "service",
      template: `service_due_${step}`,
      body: `${org.name}: service for your ${vname} ${when}. Book a slot here:`,
      link: bookingLink(org.slug, { due: d.id }),
      refId: d.id,
    });
    if (res.status === "blocked_no_consent") blocked += 1;
    else sent += 1;
    await db
      .update(serviceDues)
      .set({ remindersSent: [...(d.remindersSent as string[]), step] })
      .where(and(eq(serviceDues.orgId, ctx.orgId), eq(serviceDues.id, d.id)));
  }
  return { sent, blocked };
}

/** Send an offer to every customer who opted in to marketing. Others are counted as skipped, not messaged. */
export async function sendOffer(db: DB, ctx: StaffCtx, input: { title: string; body: string }) {
  requireRole(ctx, OWNER);
  const [org] = await db.select().from(orgs).where(eq(orgs.id, ctx.orgId));
  const all = await db.select().from(customers).where(eq(customers.orgId, ctx.orgId));
  const optedIn = all.filter((c) => c.consentMarketing);
  const id = newId();
  const token = newToken();
  const link = bookingLink(org.slug, { c: token });
  for (const c of optedIn) {
    await sendToCustomer(db, {
      orgId: ctx.orgId,
      customerId: c.id,
      category: "marketing",
      template: "offer",
      body: `${org.name}: ${input.title}. ${input.body} Reply STOP to opt out. Book:`,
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

/** Public booking from the counter QR, a reminder link or an offer link. Captures phone with consent. */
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
    const customer = await upsertCustomer(tx, org.id, { phone: input.phone, name: input.name });
    const channel: ConsentChannel = "qr_page";
    await applyConsent(tx, org.id, customer.id, input.consent, channel);
    let source = "qr";
    let serviceDueId: string | null = null;
    if (input.dueId) {
      const [d] = await tx.select().from(serviceDues).where(and(eq(serviceDues.orgId, org.id), eq(serviceDues.id, input.dueId)));
      if (d) {
        source = "reminder";
        serviceDueId = d.id;
        await tx.update(serviceDues).set({ status: "booked" }).where(eq(serviceDues.id, d.id));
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
      body: `${org.name}: we got your service request for ${formatRegNo(input.regNo)} on ${input.preferredDate}. We will confirm shortly.`,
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
  const [b] = await db.select().from(bookings).where(and(eq(bookings.orgId, ctx.orgId), eq(bookings.id, id)));
  if (!b) throw notFound("Booking");
  if (b.status === "cancelled") throw new StoreError(409, "Booking is cancelled");
  await db.update(bookings).set({ status }).where(eq(bookings.id, id));
  if (status === "confirmed") {
    const [org] = await db.select().from(orgs).where(eq(orgs.id, ctx.orgId));
    await sendToCustomer(db, {
      orgId: ctx.orgId,
      customerId: b.customerId,
      category: "service",
      template: "booking_confirmed",
      body: `${org.name}: your service for ${formatRegNo(b.regNo)} is confirmed for ${b.preferredDate}. See you!`,
      refId: id,
    });
  }
  return { ok: true };
}

export async function listCampaigns(db: DB, orgId: string) {
  const rows = await db.select().from(campaigns).where(eq(campaigns.orgId, orgId)).orderBy(desc(campaigns.createdAt));
  const bk = await db.select({ source: bookings.source }).from(bookings).where(eq(bookings.orgId, orgId));
  return rows.map((c) => ({ ...c, bookings: bk.filter((b) => b.source === `offer:${c.id}`).length }));
}

export async function listOutbox(db: DB, ctx: StaffCtx, limit = 100) {
  return db.select().from(outbox).where(eq(outbox.orgId, ctx.orgId)).orderBy(desc(outbox.createdAt)).limit(limit);
}
