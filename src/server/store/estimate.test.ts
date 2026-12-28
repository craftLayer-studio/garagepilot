import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createMemoryDb, type DB } from "../db/client";
import { estimateLines, jobCards, orgs, outbox } from "../db/schema";
import { decideAsShown, makeGarage, makeJob, VALID_GSTIN, type TestGarage } from "../test-garage";
import { addLine, createInvoice, decideLine, getPublicJob, removeLine, sendEstimate } from ".";

let db: DB;
let g: TestGarage;

beforeAll(async () => {
  db = await createMemoryDb();
  g = await makeGarage(db, { gstin: VALID_GSTIN });
});

const labour = (description: string, unitPrice: number) => ({ kind: "labour" as const, description, qty: 100, unitPrice });
const statusOf = async (id: string) => (await db.select().from(estimateLines).where(eq(estimateLines.id, id)))[0].status;

describe("lines the customer can see", () => {
  it("keeps lines added after the first estimate private until they are shared", async () => {
    const job = await makeJob(db, g);
    const first = await addLine(db, g.advisor, job.id, labour("Brake service", 50_000));
    expect((await getPublicJob(db, job.token)).lines).toHaveLength(0);
    await sendEstimate(db, g.advisor, job.id);

    const later = await addLine(db, g.advisor, job.id, labour("Secret draft", 90_000));
    const pub = await getPublicJob(db, job.token);
    expect(pub.lines.map((l) => l.id)).toEqual([first.id]);
    expect(pub.summary?.totalQuoted).toBe(59_000);
    expect(JSON.stringify(pub)).not.toContain("Secret draft");

    await sendEstimate(db, g.advisor, job.id);
    expect((await getPublicJob(db, job.token)).lines.map((l) => l.id)).toEqual([first.id, later.id]);
  });

  it("refuses a decision on a line that was not shared, without saying it exists", async () => {
    const job = await makeJob(db, g);
    await addLine(db, g.advisor, job.id, labour("Brake service", 50_000));
    await sendEstimate(db, g.advisor, job.id);
    const draft = await addLine(db, g.advisor, job.id, labour("Clutch", 90_000));
    const seen = { description: "Clutch", qty: 100, gstRate: 18, total: 106_200 };
    const refused = await decideLine(db, job.token, draft.id, "approved", seen).catch((e: Error) => e.message);
    const unknown = await decideLine(db, job.token, "no-such-line", "approved", seen).catch((e: Error) => e.message);
    expect(refused).toMatch(/changed/);
    expect(refused).toBe(unknown);
    expect(await statusOf(draft.id)).toBe("draft");
  });

  it("still shows lines saved as proposed before drafts existed", async () => {
    const job = await makeJob(db, g);
    const l = await addLine(db, g.advisor, job.id, labour("Old line", 50_000));
    await db.update(estimateLines).set({ status: "proposed" }).where(eq(estimateLines.id, l.id));
    expect((await getPublicJob(db, job.token)).lines).toHaveLength(0);
    await db.update(jobCards).set({ estimateSentAt: new Date() }).where(eq(jobCards.id, job.id));
    expect((await getPublicJob(db, job.token)).lines.map((x) => x.id)).toEqual([l.id]);
  });

  it("prepares one message for the new lines and refuses when there is nothing to share", async () => {
    const job = await makeJob(db, g);
    await expect(sendEstimate(db, g.advisor, job.id)).rejects.toThrow(/at least one/);
    const l = await addLine(db, g.advisor, job.id, labour("Brake service", 50_000));
    await sendEstimate(db, g.advisor, job.id);
    await decideAsShown(db, job.token, l.id, "approved");
    await addLine(db, g.advisor, job.id, labour("Wash", 10_000));
    await sendEstimate(db, g.advisor, job.id);
    const msgs = await db.select().from(outbox).where(and(eq(outbox.refId, job.id), eq(outbox.template, "estimate")));
    expect(msgs).toHaveLength(2);
    expect(msgs.some((m) => m.body.includes("1 item(s), ₹118 incl. GST"))).toBe(true);
  });

  it("does not bill while a line is still private", async () => {
    const job = await makeJob(db, g);
    const l = await addLine(db, g.advisor, job.id, labour("Brake service", 50_000));
    await sendEstimate(db, g.advisor, job.id);
    await decideAsShown(db, job.token, l.id, "approved");
    const draft = await addLine(db, g.advisor, job.id, labour("Wash", 10_000));
    await expect(createInvoice(db, g.advisor, job.id)).rejects.toThrow(/not shared/);
    await removeLine(db, g.advisor, job.id, draft.id);
    expect((await createInvoice(db, g.advisor, job.id)).grandTotal).toBe(59_000);
  });
});

describe("approval is for what was on the screen", () => {
  it("refuses when the amount changed since the page was loaded, then takes the new one", async () => {
    const job = await makeJob(db, g);
    const l = await addLine(db, g.advisor, job.id, labour("Brake service", 50_000));
    await sendEstimate(db, g.advisor, job.id);
    const [onScreen] = (await getPublicJob(db, job.token)).lines;
    await db.update(estimateLines).set({ unitPrice: 80_000 }).where(eq(estimateLines.id, l.id));

    await expect(decideLine(db, job.token, l.id, "approved", onScreen)).rejects.toMatchObject({ status: 409, message: expect.stringMatching(/changed/) });
    expect(await statusOf(l.id)).toBe("proposed");
    expect((await getPublicJob(db, job.token)).lines[0].total).toBe(94_400);
    await decideAsShown(db, job.token, l.id, "approved");
    expect(await statusOf(l.id)).toBe("approved");
  });

  it("refuses when staff replaced the line", async () => {
    const job = await makeJob(db, g);
    const old = await addLine(db, g.advisor, job.id, labour("Brake service", 50_000));
    await sendEstimate(db, g.advisor, job.id);
    const [onScreen] = (await getPublicJob(db, job.token)).lines;
    await removeLine(db, g.advisor, job.id, old.id);
    await addLine(db, g.advisor, job.id, labour("Brake service", 70_000));
    await sendEstimate(db, g.advisor, job.id);
    await expect(decideLine(db, job.token, old.id, "approved", onScreen)).rejects.toMatchObject({ status: 409 });
    expect((await getPublicJob(db, job.token)).lines.map((x) => [x.total, x.status])).toEqual([[82_600, "proposed"]]);
  });

  it("bills the approved amount even if the garage gets a GSTIN afterwards", async () => {
    const small = await makeGarage(db);
    const job = await makeJob(db, small);
    const a = await addLine(db, small.advisor, job.id, labour("Brake service", 50_000));
    const b = await addLine(db, small.advisor, job.id, labour("Wash", 10_000));
    await sendEstimate(db, small.advisor, job.id);
    const [, washOnScreen] = (await getPublicJob(db, job.token)).lines;
    await decideAsShown(db, job.token, a.id, "approved");
    await db.update(orgs).set({ gstin: VALID_GSTIN }).where(eq(orgs.id, small.orgId));

    // The other line now carries GST, so the old amount on screen no longer counts.
    await expect(decideLine(db, job.token, b.id, "approved", washOnScreen)).rejects.toMatchObject({ status: 409 });
    await decideAsShown(db, job.token, b.id, "approved");
    expect((await createInvoice(db, small.advisor, job.id)).grandTotal).toBe(50_000 + 11_800);
  });

  it("lets a tap on Approve and a new bill at the same moment end in one clear state", async () => {
    const job = await makeJob(db, g);
    const l = await addLine(db, g.advisor, job.id, labour("Brake service", 50_000));
    await sendEstimate(db, g.advisor, job.id);
    await decideAsShown(db, job.token, l.id, "approved");
    const [onScreen] = (await getPublicJob(db, job.token)).lines;
    const [bill, change] = await Promise.allSettled([createInvoice(db, g.advisor, job.id), decideLine(db, job.token, l.id, "declined", onScreen)]);
    expect([bill.status, change.status].sort()).toEqual(["fulfilled", "rejected"]);
    expect(await statusOf(l.id)).toBe(bill.status === "fulfilled" ? "approved" : "declined");
  });
});
