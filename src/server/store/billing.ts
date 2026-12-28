import { and, asc, eq, inArray } from "drizzle-orm";
import {
  buildUpiUri,
  chargedGstRate,
  computeInvoice,
  deductStock,
  formatINR,
  invoiceNumber,
  isGstRegistered,
  isValidVpa,
  lineAmount,
  StockError,
} from "@/domain";
import type { DB } from "../db/client";
import { estimateLines, invoices, jobCards, orgs, parts, payments, stockMovements } from "../db/schema";
import { DESK, type StaffCtx } from "./context";
import { notFound, StoreError } from "./errors";
import { newId } from "./ids";
import { lockJob, requireRole, statusLink } from "./jobs";
import { sendToCustomer } from "./messaging";

/**
 * Create the bill from approved lines: with GST for a registered garage, a plain bill without a GSTIN.
 * Totals come from the stored lines, never from the client. A ₹0 bill has nothing to pay, so it starts as paid.
 * Part stock is deducted in the same transaction; insufficient stock aborts the invoice.
 */
export async function createInvoice(db: DB, ctx: StaffCtx, jobId: string, now = Date.now()) {
  requireRole(ctx, DESK);
  return db.transaction(async (tx) => {
    const job = await lockJob(tx, ctx.orgId, jobId);
    const [existing] = await tx.select().from(invoices).where(and(eq(invoices.orgId, ctx.orgId), eq(invoices.jobId, jobId)));
    if (existing) throw new StoreError(409, `Already invoiced as ${existing.number}`);
    const lines = await tx
      .select()
      .from(estimateLines)
      .where(and(eq(estimateLines.orgId, ctx.orgId), eq(estimateLines.jobId, jobId)))
      .orderBy(asc(estimateLines.createdAt));
    if (lines.some((l) => l.status === "draft")) throw new StoreError(409, "Some lines are not shared with the customer yet. Share or remove them first");
    if (lines.some((l) => l.status === "proposed")) throw new StoreError(409, "Some estimate lines are still waiting for the customer");
    const approved = lines.filter((l) => l.status === "approved");
    if (approved.length === 0) throw new StoreError(409, "No approved lines to bill");

    // Lock the parts in one fixed order, so two bills that use the same parts wait for each other.
    const partIds = approved.flatMap((l) => (l.kind === "part" && l.partId ? [l.partId] : []));
    if (partIds.length) {
      await tx.select({ id: parts.id }).from(parts).where(and(eq(parts.orgId, ctx.orgId), inArray(parts.id, partIds))).orderBy(asc(parts.id)).for("update");
    }
    let partsCost = 0;
    for (const l of approved.filter((x) => x.kind === "part" && x.partId)) {
      const [p] = await tx.select().from(parts).where(and(eq(parts.orgId, ctx.orgId), eq(parts.id, l.partId as string)));
      if (!p) throw notFound("Part");
      let left: number;
      try {
        left = deductStock(p.stock, l.qty, p.name);
      } catch (e) {
        if (e instanceof StockError) throw new StoreError(409, e.message);
        throw e;
      }
      await tx.update(parts).set({ stock: left }).where(eq(parts.id, p.id));
      await tx.insert(stockMovements).values({
        id: newId(),
        orgId: ctx.orgId,
        partId: p.id,
        kind: "job_use",
        qty: -l.qty,
        unitCost: p.unitCost,
        jobId,
        reference: job.number,
      });
      partsCost += lineAmount(p.unitCost, l.qty);
    }

    const [org] = await tx.select().from(orgs).where(eq(orgs.id, ctx.orgId)).for("no key update");
    const registered = isGstRegistered(org.gstin);
    const totals = computeInvoice(
      approved.map((l) => ({
        kind: l.kind as "part" | "labour",
        description: l.description,
        code: l.code,
        qty: l.qty,
        unitPrice: l.unitPrice,
        gstRate: chargedGstRate(l.gstRate, registered),
      })),
      false,
    );
    const seq = org.invoiceSeq + 1;
    await tx.update(orgs).set({ invoiceSeq: seq }).where(eq(orgs.id, ctx.orgId));
    const id = newId();
    const number = invoiceNumber(seq, now);
    await tx.insert(invoices).values({
      id,
      orgId: ctx.orgId,
      jobId,
      number,
      lines: totals.lines,
      partsTaxable: totals.partsTaxable,
      labourTaxable: totals.labourTaxable,
      taxable: totals.taxable,
      cgst: totals.cgst,
      sgst: totals.sgst,
      igst: totals.igst,
      roundOff: totals.roundOff,
      grandTotal: totals.grandTotal,
      partsCost,
      status: totals.grandTotal === 0 ? "paid" : "unpaid",
      issuedAt: new Date(now),
    });
    await sendToCustomer(tx, {
      orgId: ctx.orgId,
      customerId: job.customerId,
      category: "service",
      template: "invoice",
      body:
        totals.grandTotal === 0
          ? `${org.name}: bill ${number} is ${formatINR(0)}, nothing to pay. View it here:`
          : `${org.name}: bill ${number} for ${formatINR(totals.grandTotal)}. View it and pay here:`,
      link: statusLink(job.token),
      refId: job.id,
    });
    return { id, number, grandTotal: totals.grandTotal };
  });
}

export const PAYMENT_MODES = ["cash", "upi", "card"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

/** Record a payment against an invoice. Amount may not exceed the outstanding balance. */
export async function recordPayment(
  db: DB,
  ctx: StaffCtx,
  invoiceId: string,
  input: { mode: PaymentMode; amount: number; reference?: string },
) {
  requireRole(ctx, DESK);
  return db.transaction(async (tx) => {
    const [inv] = await tx.select().from(invoices).where(and(eq(invoices.orgId, ctx.orgId), eq(invoices.id, invoiceId))).for("update");
    if (!inv) throw notFound("Invoice");
    const due = inv.grandTotal - inv.paid;
    if (due <= 0) throw new StoreError(409, "Invoice is already paid");
    if (!Number.isInteger(input.amount) || input.amount <= 0) throw new StoreError(400, "Amount must be positive");
    if (input.amount > due) throw new StoreError(400, `Amount is more than the balance of ${formatINR(due)}`);
    await tx.insert(payments).values({
      id: newId(),
      orgId: ctx.orgId,
      invoiceId,
      mode: input.mode,
      amount: input.amount,
      reference: input.reference ?? null,
    });
    const paid = inv.paid + input.amount;
    const status = paid >= inv.grandTotal ? "paid" : "partial";
    await tx.update(invoices).set({ paid, status }).where(eq(invoices.id, invoiceId));
    return { ok: true, paid, status };
  });
}

/** UPI intent link for the outstanding balance, or null when the garage has no UPI ID or nothing is due. */
export function upiLinkFor(org: { upiVpa: string | null; name: string }, inv: { number: string; grandTotal: number; paid: number }) {
  const due = inv.grandTotal - inv.paid;
  if (!org.upiVpa || !isValidVpa(org.upiVpa) || due <= 0) return null;
  return buildUpiUri({ vpa: org.upiVpa, payeeName: org.name, amount: due, note: `Bill ${inv.number}`, reference: inv.number });
}

/** Printable invoice data for staff (or for the public page via token). */
export async function getInvoiceForJob(db: DB, orgId: string, jobId: string) {
  const [inv] = await db.select().from(invoices).where(and(eq(invoices.orgId, orgId), eq(invoices.jobId, jobId)));
  if (!inv) return null;
  const [org] = await db.select().from(orgs).where(eq(orgs.id, orgId));
  const [job] = await db.select().from(jobCards).where(eq(jobCards.id, jobId));
  return { invoice: inv, org, upiLink: upiLinkFor(org, inv), statusUrl: statusLink(job.token) };
}
