import { and, asc, eq } from "drizzle-orm";
import {
  canTransition,
  DEFAULT_LABOUR_GST_RATE,
  formatINR,
  isValidGstRate,
  isValidHsn,
  LABOUR_SAC,
  summarizeEstimate,
  type JobStage,
  type LineStatus,
  type Qty100,
} from "@/domain";
import type { DB } from "../db/client";
import { estimateLines, invoices, jobCards, orgs, parts } from "../db/schema";
import { DESK, type StaffCtx } from "./context";
import { notFound, StoreError } from "./errors";
import { newId } from "./ids";
import { requireRole, statusLink } from "./jobs";
import { sendToCustomer } from "./messaging";

export type AddLineInput =
  | { kind: "part"; partId: string; qty: Qty100; unitPrice?: number }
  | { kind: "labour"; description: string; qty: Qty100; unitPrice: number; gstRate?: number };

async function openJob(db: DB, orgId: string, jobId: string) {
  const [job] = await db.select().from(jobCards).where(and(eq(jobCards.orgId, orgId), eq(jobCards.id, jobId)));
  if (!job) throw notFound("Job card");
  if (job.stage === "delivered") throw new StoreError(409, "Delivered job cards are closed");
  const [inv] = await db.select({ id: invoices.id }).from(invoices).where(and(eq(invoices.orgId, orgId), eq(invoices.jobId, jobId)));
  if (inv) throw new StoreError(409, "The job is already invoiced");
  return job;
}

/** Add an estimate line. Part lines take name, HSN, GST rate and cost from the parts master. */
export async function addLine(db: DB, ctx: StaffCtx, jobId: string, input: AddLineInput) {
  requireRole(ctx, DESK);
  await openJob(db, ctx.orgId, jobId);
  const id = newId();
  if (input.kind === "part") {
    const [p] = await db.select().from(parts).where(and(eq(parts.orgId, ctx.orgId), eq(parts.id, input.partId)));
    if (!p) throw notFound("Part");
    await db.insert(estimateLines).values({
      id,
      orgId: ctx.orgId,
      jobId,
      kind: "part",
      partId: p.id,
      description: [p.brand, p.name].filter(Boolean).join(" "),
      code: p.hsn,
      qty: input.qty,
      unitPrice: input.unitPrice ?? p.sellPrice,
      unitCost: p.unitCost,
      gstRate: p.gstRate,
    });
  } else {
    const rate = input.gstRate ?? DEFAULT_LABOUR_GST_RATE;
    if (!isValidGstRate(rate)) throw new StoreError(400, "Unsupported GST rate");
    await db.insert(estimateLines).values({
      id,
      orgId: ctx.orgId,
      jobId,
      kind: "labour",
      description: input.description,
      code: LABOUR_SAC,
      qty: input.qty,
      unitPrice: input.unitPrice,
      gstRate: rate,
    });
  }
  return { id };
}

export async function removeLine(db: DB, ctx: StaffCtx, jobId: string, lineId: string) {
  requireRole(ctx, DESK);
  await openJob(db, ctx.orgId, jobId);
  const [l] = await db
    .select()
    .from(estimateLines)
    .where(and(eq(estimateLines.orgId, ctx.orgId), eq(estimateLines.jobId, jobId), eq(estimateLines.id, lineId)));
  if (!l) throw notFound("Line");
  if (l.status === "approved") throw new StoreError(409, "Approved lines cannot be removed");
  await db.delete(estimateLines).where(eq(estimateLines.id, lineId));
  return { ok: true };
}

/** Send the estimate link to the customer and move the job to "Waiting approval" when possible. */
export async function sendEstimate(db: DB, ctx: StaffCtx, jobId: string, now = Date.now()) {
  requireRole(ctx, DESK);
  const job = await openJob(db, ctx.orgId, jobId);
  const lines = await db
    .select()
    .from(estimateLines)
    .where(and(eq(estimateLines.orgId, ctx.orgId), eq(estimateLines.jobId, jobId)));
  const pending = lines.filter((l) => l.status === "proposed");
  if (pending.length === 0) throw new StoreError(409, "Add at least one new line before sending the estimate");
  const summary = summarizeEstimate(pending.map((l) => ({ ...l, status: l.status as LineStatus })));
  const [org] = await db.select().from(orgs).where(eq(orgs.id, ctx.orgId));
  return db.transaction(async (tx) => {
    const stage = job.stage as JobStage;
    const moveTo = canTransition(stage, "awaiting_approval") ? "awaiting_approval" : stage;
    await tx
      .update(jobCards)
      .set({
        estimateSentAt: new Date(now),
        stage: moveTo,
        ...(moveTo !== stage ? { stageChangedAt: new Date(now) } : {}),
      })
      .where(and(eq(jobCards.orgId, ctx.orgId), eq(jobCards.id, jobId)));
    const res = await sendToCustomer(tx, {
      orgId: ctx.orgId,
      customerId: job.customerId,
      category: "service",
      template: "estimate",
      body: `${org.name}: estimate for job ${job.number} is ready, ${pending.length} item(s), ${formatINR(summary.totalQuoted)} incl. GST. Approve or decline each item here:`,
      link: statusLink(job.token),
      refId: job.id,
    });
    return { ok: true, message: res.status };
  });
}

/** Customer decision on one line, from the public status page (identified by the job token). */
export async function decideLine(db: DB, token: string, lineId: string, decision: "approved" | "declined", now = Date.now()) {
  const [job] = await db.select().from(jobCards).where(eq(jobCards.token, token));
  if (!job) throw notFound("Job card");
  if (job.stage === "delivered") throw new StoreError(409, "This job is closed");
  const [inv] = await db.select({ id: invoices.id }).from(invoices).where(and(eq(invoices.orgId, job.orgId), eq(invoices.jobId, job.id)));
  if (inv) throw new StoreError(409, "The job is already invoiced; call the garage to change items");
  const [line] = await db
    .select()
    .from(estimateLines)
    .where(and(eq(estimateLines.orgId, job.orgId), eq(estimateLines.jobId, job.id), eq(estimateLines.id, lineId)));
  if (!line) throw notFound("Line");
  await db
    .update(estimateLines)
    .set({ status: decision, decidedAt: new Date(now) })
    .where(and(eq(estimateLines.orgId, job.orgId), eq(estimateLines.id, lineId)));
  const all = await db
    .select()
    .from(estimateLines)
    .where(and(eq(estimateLines.orgId, job.orgId), eq(estimateLines.jobId, job.id)))
    .orderBy(asc(estimateLines.createdAt));
  return { ok: true, summary: summarizeEstimate(all.map((l) => ({ ...l, status: l.status as LineStatus }))) };
}

export function validatePartInput(p: { hsn: string; gstRate: number }) {
  if (!isValidHsn(p.hsn)) throw new StoreError(400, "HSN must be 4, 6 or 8 digits");
  if (!isValidGstRate(p.gstRate)) throw new StoreError(400, "Unsupported GST rate");
}
