import { and, asc, eq, inArray } from "drizzle-orm";
import {
  canTransition,
  chargedGstRate,
  DEFAULT_LABOUR_GST_RATE,
  formatINR,
  isGstRegistered,
  isValidGstRate,
  isValidHsn,
  LABOUR_SAC,
  matchesSeen,
  summarizeEstimate,
  type JobStage,
  type LineStatus,
  type Qty100,
  type SeenLine,
} from "@/domain";
import type { DB, Tx } from "../db/client";
import { estimateLines, invoices, jobCards, orgs, parts } from "../db/schema";
import { DESK, type StaffCtx } from "./context";
import { notFound, StoreError } from "./errors";
import { newId } from "./ids";
import { lockJob, requireRole, statusLink } from "./jobs";
import { sendToCustomer } from "./messaging";

export type AddLineInput =
  | { kind: "part"; partId: string; qty: Qty100; unitPrice?: number }
  | { kind: "labour"; description: string; qty: Qty100; unitPrice: number; gstRate?: number };

/** Lock a job whose estimate may still change. */
async function openJob(db: Tx, orgId: string, jobId: string) {
  const job = await lockJob(db, orgId, jobId);
  if (job.stage === "delivered") throw new StoreError(409, "Delivered job cards are closed");
  const [inv] = await db.select({ id: invoices.id }).from(invoices).where(and(eq(invoices.orgId, orgId), eq(invoices.jobId, jobId)));
  if (inv) throw new StoreError(409, "The job is already invoiced");
  return job;
}

/**
 * Add an estimate line. Part lines take name, HSN, GST rate and cost from the parts master.
 * The line is a draft: the customer does not see it until the estimate is shared.
 */
export async function addLine(db: DB, ctx: StaffCtx, jobId: string, input: AddLineInput) {
  requireRole(ctx, DESK);
  return db.transaction((tx) => insertDraft(tx, ctx, jobId, input));
}

async function insertDraft(db: Tx, ctx: StaffCtx, jobId: string, input: AddLineInput) {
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
      status: "draft",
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
      status: "draft",
    });
  }
  return { id };
}

export async function removeLine(db: DB, ctx: StaffCtx, jobId: string, lineId: string) {
  requireRole(ctx, DESK);
  return db.transaction(async (tx) => {
    await openJob(tx, ctx.orgId, jobId);
    const [l] = await tx
      .select()
      .from(estimateLines)
      .where(and(eq(estimateLines.orgId, ctx.orgId), eq(estimateLines.jobId, jobId), eq(estimateLines.id, lineId)));
    if (!l) throw notFound("Line");
    if (l.status === "approved") throw new StoreError(409, "Approved lines cannot be removed");
    await tx.delete(estimateLines).where(eq(estimateLines.id, lineId));
    return { ok: true };
  });
}

/**
 * Share the estimate: put the draft lines on the customer's page, prepare the message with the link and
 * move the job to "Waiting approval" when possible.
 */
export async function sendEstimate(db: DB, ctx: StaffCtx, jobId: string, now = Date.now()) {
  requireRole(ctx, DESK);
  return db.transaction(async (tx) => {
    const job = await openJob(tx, ctx.orgId, jobId);
    const pending = await tx
      .select()
      .from(estimateLines)
      .where(and(eq(estimateLines.orgId, ctx.orgId), eq(estimateLines.jobId, jobId), inArray(estimateLines.status, ["draft", "proposed"])));
    if (pending.length === 0) throw new StoreError(409, "Add at least one new line before sharing the estimate");
    const [org] = await tx.select().from(orgs).where(eq(orgs.id, ctx.orgId));
    const registered = isGstRegistered(org.gstin);
    const { totalQuoted } = summarizeEstimate(
      pending.map((l) => ({ ...l, gstRate: chargedGstRate(l.gstRate, registered), status: "proposed" as const })),
    );
    await tx
      .update(estimateLines)
      .set({ status: "proposed" })
      .where(and(eq(estimateLines.orgId, ctx.orgId), eq(estimateLines.jobId, jobId), eq(estimateLines.status, "draft")));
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
      body: `${org.name}: estimate for job ${job.number} is ready, ${pending.length} item(s), ${formatINR(totalQuoted)}${registered ? " incl. GST" : ""}. Approve or decline each item here:`,
      link: statusLink(job.token),
      refId: job.id,
    });
    return { ok: true, message: res.status };
  });
}

/** From here on the part may be fitted already, so an approved line can no longer be declined online. */
const WORK_STARTED: readonly string[] = ["in_repair", "washing", "ready"];

/**
 * Customer decision on one line, from the public status page (identified by the job token). `seen` is
 * what the page showed for the line. It is only compared, never saved: when the line is no longer the
 * same the decision is refused, so nobody approves an amount they did not see.
 */
export async function decideLine(
  db: DB,
  token: string,
  lineId: string,
  decision: "approved" | "declined",
  seen: SeenLine,
  now = Date.now(),
) {
  const [found] = await db.select({ id: jobCards.id, orgId: jobCards.orgId }).from(jobCards).where(eq(jobCards.token, token));
  if (!found) throw notFound("Job card");
  return db.transaction(async (tx) => {
    const job = await lockJob(tx, found.orgId, found.id);
    if (job.stage === "delivered") throw new StoreError(409, "This job is closed");
    const [inv] = await tx.select({ id: invoices.id }).from(invoices).where(and(eq(invoices.orgId, job.orgId), eq(invoices.jobId, job.id)));
    if (inv) throw new StoreError(409, "The job is already invoiced; call the garage to change items");
    const lines = await sharedLines(tx, job);
    const line = lines.find((l) => l.id === lineId);
    // The same answer for a removed line and for a private one: the reply must not reveal drafts.
    if (!line || !matchesSeen(line, seen)) {
      throw new StoreError(409, "The garage changed this item. The page now shows the new list: check it and decide again");
    }
    if (line.status === "approved" && decision === "declined" && WORK_STARTED.includes(job.stage)) {
      throw new StoreError(409, "Work on this vehicle has started. Call the garage to change an approved item");
    }
    // Saving the shown GST rate keeps the approved amount when the garage's GST status changes later.
    const change = { status: decision, decidedAt: new Date(now), ...(decision === "approved" ? { gstRate: line.gstRate } : {}) };
    await tx.update(estimateLines).set(change).where(and(eq(estimateLines.orgId, job.orgId), eq(estimateLines.id, lineId)));
    return { ok: true, summary: summarizeEstimate(lines.map((l) => (l.id === lineId ? { ...l, status: decision } : l))) };
  });
}

/** Lines the garage shared with the customer, at the GST rate really charged. Drafts are left out. */
export async function sharedLines(db: DB | Tx, job: { id: string; orgId: string; estimateSentAt: Date | null }) {
  if (!job.estimateSentAt) return [];
  const [org] = await db.select().from(orgs).where(eq(orgs.id, job.orgId));
  const registered = isGstRegistered(org.gstin);
  const lines = await db
    .select()
    .from(estimateLines)
    .where(and(eq(estimateLines.orgId, job.orgId), eq(estimateLines.jobId, job.id)))
    .orderBy(asc(estimateLines.createdAt));
  return lines
    .filter((l) => l.status !== "draft")
    .map((l) => ({ ...l, gstRate: chargedGstRate(l.gstRate, registered), status: l.status as LineStatus }));
}

export function validatePartInput(p: { hsn: string; gstRate: number }) {
  if (!isValidHsn(p.hsn)) throw new StoreError(400, "HSN must be 4, 6 or 8 digits");
  if (!isValidGstRate(p.gstRate)) throw new StoreError(400, "Unsupported GST rate");
}
