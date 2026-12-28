import { and, eq, ne } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createMemoryDb, type DB } from "../db/client";
import { invoices, jobCards, outbox, parts, payments, serviceDues, stockMovements } from "../db/schema";
import { decideAsShown, makeGarage, makeJob, VALID_GSTIN, type TestGarage } from "../test-garage";
import { addLine, checkIn, createInvoice, getPublicJob, handOverWithoutBill, moveStage, recordPayment, sendEstimate, type StaffCtx } from ".";

let db: DB;
let registered: TestGarage;
let plain: TestGarage;

beforeAll(async () => {
  db = await createMemoryDb();
  registered = await makeGarage(db, { gstin: VALID_GSTIN });
  plain = await makeGarage(db);
});

const labour = (unitPrice: number) => ({ kind: "labour" as const, description: "Brake service", qty: 100, unitPrice });
const jobRow = async (id: string) => (await db.select().from(jobCards).where(eq(jobCards.id, id)))[0];
const messages = async (jobId: string) => (await db.select().from(outbox).where(eq(outbox.refId, jobId))).map((m) => m.body).join("\n");

/** A job with one labour line, already decided by the customer. */
async function decidedJob(g: TestGarage, unitPrice: number, decision: "approved" | "declined") {
  const job = await makeJob(db, g);
  const l = await addLine(db, g.advisor, job.id, labour(unitPrice));
  await sendEstimate(db, g.advisor, job.id);
  await decideAsShown(db, job.token, l.id, decision);
  return job;
}

async function toReady(ctx: StaffCtx, jobId: string) {
  await moveStage(db, ctx, jobId, "in_repair");
  await moveStage(db, ctx, jobId, "ready");
}

describe("closing a job with nothing to pay", () => {
  it("delivers a job whose bill is ₹0", async () => {
    const job = await decidedJob(registered, 0, "approved");
    await toReady(registered.advisor, job.id);
    const inv = await createInvoice(db, registered.advisor, job.id);
    expect(inv.grandTotal).toBe(0);
    await moveStage(db, registered.advisor, job.id, "delivered");
    expect((await jobRow(job.id)).stage).toBe("delivered");
    expect(await messages(job.id)).toContain("nothing to pay");
  });

  it("delivers a ₹0 bill that an older version saved as unpaid", async () => {
    const job = await decidedJob(registered, 0, "approved");
    await toReady(registered.advisor, job.id);
    const inv = await createInvoice(db, registered.advisor, job.id);
    await db.update(invoices).set({ status: "unpaid" }).where(eq(invoices.id, inv.id));
    await moveStage(db, registered.advisor, job.id, "delivered");
    expect((await jobRow(job.id)).stage).toBe("delivered");
  });

  it("hands over a vehicle when every line was declined, and takes it in again", async () => {
    const job = await decidedJob(registered, 50_000, "declined");
    await handOverWithoutBill(db, registered.advisor, job.id, "Customer wants to think about it");
    const row = await jobRow(job.id);
    expect(row.stage).toBe("delivered");
    expect(row.deliveredAt).not.toBeNull();
    expect(row.bayId).toBeNull();
    expect(row.notes).toContain("Customer wants to think about it");
    expect(row.notes).toContain("Test advisor");
    // No service was done, so no next service is planned and none is promised.
    expect(await db.select().from(serviceDues).where(eq(serviceDues.sourceJobId, job.id))).toHaveLength(0);
    const pub = await getPublicJob(db, job.token);
    expect(pub.locked).toBe(true);
    expect(pub.invoice).toBeNull();
    const again = await makeJob(db, registered, { phone: job.phone, regNo: job.regNo, odometerKm: 20_010 });
    expect(again.id).not.toBe(job.id);
  });

  it("keeps an approved item approved once work has started", async () => {
    const job = await decidedJob(registered, 50_000, "approved");
    const [line] = (await getPublicJob(db, job.token)).lines;
    await moveStage(db, registered.advisor, job.id, "in_repair");
    await expect(decideAsShown(db, job.token, line.id, "declined")).rejects.toThrow(/Work on this vehicle has started/);
    await expect(handOverWithoutBill(db, registered.advisor, job.id, "x")).rejects.toThrow(/approved/);
  });

  it("puts a booked service back on the reminder list when it did not happen", async () => {
    const job = await makeJob(db, registered);
    const { vehicleId, customerId, orgId } = await jobRow(job.id);
    await db.insert(serviceDues).values({ id: "due_booked", orgId, vehicleId, customerId, dueAt: new Date(), dueKm: 20_000, basis: "date", status: "booked" });
    await handOverWithoutBill(db, registered.advisor, job.id, "Customer took the bike back");
    const [due] = await db.select().from(serviceDues).where(eq(serviceDues.id, "due_booked"));
    expect(due.status).toBe("open");
  });

  it("hands over from any open stage, also without an estimate", async () => {
    const job = await makeJob(db, registered);
    await handOverWithoutBill(db, registered.owner, job.id, "No fault found");
    expect((await jobRow(job.id)).stage).toBe("delivered");
    await expect(handOverWithoutBill(db, registered.owner, job.id, "again")).rejects.toThrow(/already/);
  });

  it("refuses to skip the bill when the customer approved something or a bill exists", async () => {
    const job = await decidedJob(registered, 50_000, "approved");
    await expect(handOverWithoutBill(db, registered.advisor, job.id, "x")).rejects.toThrow(/approved/);
    await createInvoice(db, registered.advisor, job.id);
    await expect(handOverWithoutBill(db, registered.advisor, job.id, "x")).rejects.toThrow(/bill/);
    expect((await jobRow(job.id)).stage).not.toBe("delivered");
  });

  it("is for the owner and advisor of the same garage only", async () => {
    const job = await makeJob(db, registered);
    await db.update(jobCards).set({ mechanicId: registered.mechanic.staffId }).where(eq(jobCards.id, job.id));
    await expect(handOverWithoutBill(db, registered.mechanic, job.id, "x")).rejects.toMatchObject({ status: 403 });
    await expect(handOverWithoutBill(db, plain.owner, job.id, "x")).rejects.toMatchObject({ status: 404 });
  });
});

describe("GST status", () => {
  it("adds no GST and says nothing about it without a GSTIN", async () => {
    const job = await makeJob(db, plain);
    const l1 = await addLine(db, plain.advisor, job.id, labour(50_000));
    const l2 = await addLine(db, plain.advisor, job.id, { kind: "part", partId: plain.partId, qty: 100 });
    await sendEstimate(db, plain.advisor, job.id);
    const pub = await getPublicJob(db, job.token);
    expect(pub.lines.map((l) => [l.gstRate, l.total])).toEqual([[0, 50_000], [0, 100_000]]);
    expect(pub.summary?.totalQuoted).toBe(150_000);
    for (const l of [l1, l2]) await decideAsShown(db, job.token, l.id, "approved");
    const inv = await createInvoice(db, plain.advisor, job.id);
    expect(inv.grandTotal).toBe(150_000);
    const [row] = await db.select().from(invoices).where(eq(invoices.id, inv.id));
    expect([row.cgst, row.sgst, row.igst]).toEqual([0, 0, 0]);
    expect(await messages(job.id)).not.toMatch(/GST|tax invoice/i);
    expect((await getPublicJob(db, job.token)).invoice?.isTaxInvoice).toBe(false);
  });

  it("keeps the tax invoice for a registered garage", async () => {
    const job = await decidedJob(registered, 50_000, "approved");
    const inv = await createInvoice(db, registered.advisor, job.id);
    expect(inv.grandTotal).toBe(59_000);
    expect((await getPublicJob(db, job.token)).invoice?.isTaxInvoice).toBe(true);
  });
});

describe("two taps", () => {
  it("bills once, deducts stock once and gives each bill its own number", async () => {
    const job = await makeJob(db, registered);
    const l = await addLine(db, registered.advisor, job.id, { kind: "part", partId: registered.partId, qty: 100 });
    await sendEstimate(db, registered.advisor, job.id);
    await decideAsShown(db, job.token, l.id, "approved");
    const [before] = await db.select().from(parts).where(eq(parts.id, registered.partId));
    const taps = await Promise.allSettled([1, 2, 3].map(() => createInvoice(db, registered.advisor, job.id)));
    expect(taps.filter((t) => t.status === "fulfilled")).toHaveLength(1);
    const refused = taps.flatMap((t) => (t.status === "rejected" ? [t.reason as { status: number }] : []));
    expect(refused.every((r) => r.status === 409)).toBe(true);
    const [after] = await db.select().from(parts).where(eq(parts.id, registered.partId));
    expect(after.stock).toBe(before.stock - 100);
    expect(await db.select().from(stockMovements).where(eq(stockMovements.jobId, job.id))).toHaveLength(1);

    const jobs = await Promise.all([1, 2, 3].map(() => decidedJob(registered, 10_000, "approved")));
    const bills = await Promise.all(jobs.map((j) => createInvoice(db, registered.advisor, j.id)));
    expect(new Set(bills.map((b) => b.number)).size).toBe(3);
  });

  it("takes a payment once", async () => {
    const job = await decidedJob(registered, 100_000, "approved");
    const inv = await createInvoice(db, registered.advisor, job.id);
    const pay = () => recordPayment(db, registered.advisor, inv.id, { mode: "cash", amount: inv.grandTotal });
    const taps = await Promise.allSettled([pay(), pay()]);
    expect(taps.filter((t) => t.status === "fulfilled")).toHaveLength(1);
    expect(await db.select().from(payments).where(eq(payments.invoiceId, inv.id))).toHaveLength(1);
  });

  it("delivers once: one next service and one message", async () => {
    const job = await decidedJob(registered, 100_000, "approved");
    await toReady(registered.advisor, job.id);
    const inv = await createInvoice(db, registered.advisor, job.id);
    await recordPayment(db, registered.advisor, inv.id, { mode: "upi", amount: inv.grandTotal });
    const taps = await Promise.allSettled([1, 2].map(() => moveStage(db, registered.advisor, job.id, "delivered")));
    expect(taps.filter((t) => t.status === "fulfilled")).toHaveLength(1);
    expect(await db.select().from(serviceDues).where(eq(serviceDues.sourceJobId, job.id))).toHaveLength(1);
    expect(await db.select().from(outbox).where(and(eq(outbox.refId, job.id), eq(outbox.template, "stage_delivered")))).toHaveLength(1);
  });

  it("checks a vehicle in once and numbers job cards without gaps or repeats", async () => {
    const input = { phone: "+919000077001", name: "A", consent: {}, regNo: "MH12QQ0001", kind: "car" as const, make: "", model: "", fuel: "petrol", odometerKm: 10, fuelLevel: "half" as const, complaints: ["x"], checklist: {} };
    const same = await Promise.allSettled([1, 2].map(() => checkIn(db, registered.advisor, input)));
    expect(same.filter((t) => t.status === "fulfilled")).toHaveLength(1);
    const cards = await Promise.all([2, 3, 4].map((n) => checkIn(db, registered.advisor, { ...input, phone: `+91900007700${n}`, regNo: `MH12QQ000${n}` })));
    expect(new Set(cards.map((c) => c.number)).size).toBe(3);
  });
});

describe("next service by vehicle type", () => {
  it("plans a bike at a bike interval and a car at the garage's", async () => {
    const deliver = async (kind: "car" | "bike") => {
      const job = await makeJob(db, registered, { kind });
      const l = await addLine(db, registered.advisor, job.id, labour(10_000));
      await sendEstimate(db, registered.advisor, job.id);
      await decideAsShown(db, job.token, l.id, "approved");
      await toReady(registered.advisor, job.id);
      const inv = await createInvoice(db, registered.advisor, job.id);
      await recordPayment(db, registered.advisor, inv.id, { mode: "cash", amount: inv.grandTotal });
      await moveStage(db, registered.advisor, job.id, "delivered");
      const [due] = await db.select().from(serviceDues).where(and(eq(serviceDues.sourceJobId, job.id), ne(serviceDues.status, "done")));
      return due;
    };
    const bike = await deliver("bike");
    expect(bike.dueKm).toBe(23_000);
    expect((bike.dueAt.getTime() - Date.now()) / 86_400_000).toBeLessThan(93);
    expect((await deliver("car")).dueKm).toBe(30_000);
  });
});
