import { and, desc, eq, gte } from "drizzle-orm";
import { buildReport, isLowStock, startOfDayIST, startOfMonthIST, type JobStage } from "@/domain";
import type { DB } from "../db/client";
import { bookings, invoices, jobCards, outbox, parts, payments } from "../db/schema";
import { OWNER, type StaffCtx } from "./context";
import { requireRole } from "./jobs";
import { listCampaigns, listDue } from "./reminders";

/** Owner dashboard: stages, revenue, parts margin, collections, due list, low stock, follow-up results. */
export async function getDashboard(db: DB, ctx: StaffCtx, now = Date.now()) {
  requireRole(ctx, OWNER);
  const month = startOfMonthIST(now);
  const today = startOfDayIST(now);
  const jobs = await db.select({ stage: jobCards.stage }).from(jobCards).where(eq(jobCards.orgId, ctx.orgId));
  const inv = await db.select().from(invoices).where(and(eq(invoices.orgId, ctx.orgId), gte(invoices.issuedAt, new Date(month))));
  const pays = await db.select().from(payments).where(and(eq(payments.orgId, ctx.orgId), gte(payments.createdAt, new Date(month))));
  const input = {
    jobs: jobs.map((j) => ({ stage: j.stage as JobStage })),
    invoices: inv.map((i) => ({ issuedAt: i.issuedAt.getTime(), grandTotal: i.grandTotal, partsTaxable: i.partsTaxable, labourTaxable: i.labourTaxable })),
    partSales: inv.map((i) => ({ at: i.issuedAt.getTime(), revenue: i.partsTaxable, cost: i.partsCost })),
    payments: pays.map((p) => ({ at: p.createdAt.getTime(), amount: p.amount, mode: p.mode })),
  };
  const monthReport = buildReport(input, month);
  const todayReport = buildReport(input, today);
  const due = await listDue(db, ctx.orgId, now);
  const partRows = await db.select().from(parts).where(eq(parts.orgId, ctx.orgId));
  const msgs = await db.select().from(outbox).where(and(eq(outbox.orgId, ctx.orgId), gte(outbox.createdAt, new Date(month))));
  const bk = await db.select().from(bookings).where(eq(bookings.orgId, ctx.orgId)).orderBy(desc(bookings.createdAt));
  const reminderMsgs = msgs.filter((m) => m.template.startsWith("service_due"));
  return {
    now,
    month: monthReport,
    today: todayReport,
    paymentsByMode: ["cash", "upi", "card"].map((mode) => ({
      mode,
      amount: pays.filter((p) => p.mode === mode).reduce((a, p) => a + p.amount, 0),
    })),
    due: due.filter((d) => d.state !== "later").slice(0, 20),
    dueTotal: due.length,
    lowStock: partRows.filter((p) => isLowStock(p.stock, p.reorderLevel)).map((p) => ({ id: p.id, name: p.name, stock: p.stock, reorderLevel: p.reorderLevel, unit: p.unit })),
    followUps: {
      remindersSent: reminderMsgs.filter((m) => m.status !== "blocked_no_consent").length,
      remindersBlocked: reminderMsgs.filter((m) => m.status === "blocked_no_consent").length,
      bookingsFromReminders: bk.filter((b) => b.source === "reminder").length,
      bookingsFromQr: bk.filter((b) => b.source === "qr").length,
      bookingsFromOffers: bk.filter((b) => b.source.startsWith("offer:")).length,
      campaigns: await listCampaigns(db, ctx.orgId),
    },
    messagesThisMonth: msgs.length,
  };
}
