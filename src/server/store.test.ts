import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createMemoryDb, type DB } from "./db/client";
import { consentRecords, customers, jobCards, outbox, parts, staff } from "./db/schema";
import { DEMO, seedDemo } from "./seed";
import { decideAsShown } from "./test-garage";
import {
  addLine,
  assignJob,
  checkIn,
  createBooking,
  createInvoice,
  getDashboard,
  getJob,
  getPublicJob,
  listBoard,
  listDue,
  moveStage,
  readSession,
  recordPayment,
  recordPurchase,
  requestOtp,
  runReminders,
  sendEstimate,
  sendOffer,
  setConsentByToken,
  signSession,
  StoreError,
  verifyOtp,
  type StaffCtx,
} from "./store";

let db: DB;
let owner: StaffCtx;
let advisor: StaffCtx;
let mechanic: StaffCtx;
let otherMechanic: StaffCtx;

beforeAll(async () => {
  db = await createMemoryDb();
  await seedDemo(db);
  const rows = await db.select().from(staff);
  const ctx = (phone: string): StaffCtx => {
    const s = rows.find((r) => r.phone === phone)!;
    return { orgId: s.orgId, staffId: s.id, role: s.role as StaffCtx["role"] };
  };
  owner = ctx(DEMO.owner.phone);
  advisor = ctx(DEMO.advisor.phone);
  mechanic = ctx(DEMO.mechanics[0].phone);
  otherMechanic = ctx(DEMO.mechanics[2].phone);
}, 60_000);

const baseCheckIn = {
  name: "Test Customer",
  consent: { service_updates: true, marketing: false },
  kind: "car" as const,
  make: "Maruti Suzuki",
  model: "Alto",
  fuel: "petrol",
  fuelLevel: "half" as const,
  complaints: ["Brake noise"],
  checklist: {},
};

describe("core loop", () => {
  it("runs check-in to delivery with line approvals, stock deduction, invoice and payment", async () => {
    const job = await checkIn(db, advisor, { ...baseCheckIn, phone: "+919000000101", regNo: "MH12ZZ0001", odometerKm: 30000 });
    expect(job.token.length).toBeGreaterThanOrEqual(20);

    const [oil] = await db.select().from(parts).where(eq(parts.name, "Engine oil 5W-30 (per litre)"));
    const stockBefore = oil.stock;
    const l1 = await addLine(db, advisor, job.id, { kind: "part", partId: oil.id, qty: 350 });
    const l2 = await addLine(db, advisor, job.id, { kind: "labour", description: "Service labour", qty: 100, unitPrice: 100000 });
    await sendEstimate(db, advisor, job.id);

    const pub = await getPublicJob(db, job.token);
    expect(pub.job.stage).toBe("awaiting_approval");
    expect(pub.lines).toHaveLength(2);
    expect(JSON.stringify(pub)).not.toContain("+919000000101");

    await decideAsShown(db, job.token, l1.id, "approved");
    await expect(createInvoice(db, advisor, job.id)).rejects.toThrow(/waiting/);
    const d = await decideAsShown(db, job.token, l2.id, "declined");
    expect(d.summary.allDecided).toBe(true);

    await assignJob(db, advisor, job.id, { mechanicId: mechanic.staffId });
    await expect(moveStage(db, mechanic, job.id, "in_repair")).rejects.toThrow(/permission/);
    await moveStage(db, advisor, job.id, "in_repair");
    await moveStage(db, mechanic, job.id, "ready");
    await expect(moveStage(db, advisor, job.id, "delivered")).rejects.toThrow(/Create the bill/);

    const inv = await createInvoice(db, advisor, job.id);
    // 550 x 3.5 = 1925 + 18% = 2271.50 -> rounds to 2272
    expect(inv.grandTotal).toBe(227200);
    const [oilAfter] = await db.select().from(parts).where(eq(parts.id, oil.id));
    expect(oilAfter.stock).toBe(stockBefore - 350);

    await expect(decideAsShown(db, job.token, l2.id, "approved")).rejects.toThrow(/invoiced/);
    await expect(recordPayment(db, advisor, inv.id, { mode: "cash", amount: inv.grandTotal + 1 })).rejects.toThrow(/balance/);
    await recordPayment(db, advisor, inv.id, { mode: "cash", amount: 100000 });
    await expect(moveStage(db, advisor, job.id, "delivered")).rejects.toThrow(/payment/);
    await recordPayment(db, advisor, inv.id, { mode: "upi", amount: inv.grandTotal - 100000 });
    await moveStage(db, advisor, job.id, "delivered");

    const due = await listDue(db, advisor.orgId);
    expect(due.some((x) => x.regNo === "MH12ZZ0001")).toBe(true);
    const pubAfter = await getPublicJob(db, job.token);
    expect(pubAfter.locked).toBe(true);
    expect(pubAfter.invoice?.state).toBe("paid");
  });

  it("refuses an invoice when stock is short and leaves stock unchanged", async () => {
    const [clutch] = await db.select().from(parts).where(eq(parts.name, "Clutch plate"));
    const job = await checkIn(db, advisor, { ...baseCheckIn, phone: "+919000000102", regNo: "MH12ZZ0002", odometerKm: 1000 });
    const l = await addLine(db, advisor, job.id, { kind: "part", partId: clutch.id, qty: clutch.stock + 100 });
    await sendEstimate(db, advisor, job.id);
    await decideAsShown(db, job.token, l.id, "approved");
    await expect(createInvoice(db, advisor, job.id)).rejects.toThrow(/Not enough stock/);
    const [after] = await db.select().from(parts).where(eq(parts.id, clutch.id));
    expect(after.stock).toBe(clutch.stock);
    await recordPurchase(db, advisor, { partId: clutch.id, qty: 500, unitCost: 240000, supplier: "X", reference: "R1" });
    const inv = await createInvoice(db, advisor, job.id);
    expect(inv.number).toMatch(/^GP\/\d{2}-\d{2}\/\d{5}$/);
  });

  it("rejects a second open job for the same vehicle and a lower odometer", async () => {
    await checkIn(db, advisor, { ...baseCheckIn, phone: "+919000000103", regNo: "MH12ZZ0003", odometerKm: 5000 });
    await expect(checkIn(db, advisor, { ...baseCheckIn, phone: "+919000000103", regNo: "MH12ZZ0003", odometerKm: 5100 })).rejects.toThrow(/open job/);
    await expect(checkIn(db, advisor, { ...baseCheckIn, phone: "+919000000101", regNo: "MH12ZZ0001", odometerKm: 100 })).rejects.toThrow(/below/);
  });
});

describe("roles and tenancy", () => {
  it("enforces roles on the server", async () => {
    await expect(checkIn(db, mechanic, { ...baseCheckIn, phone: "+919000000104", regNo: "MH12ZZ0004", odometerKm: 1 })).rejects.toThrow(StoreError);
    await expect(getDashboard(db, advisor)).rejects.toThrow(/permission/);
    await expect(sendOffer(db, advisor, { title: "x", body: "y" })).rejects.toThrow(/permission/);
    const board = await listBoard(db, otherMechanic);
    expect(board.jobs.every((j) => j.mechanicId === otherMechanic.staffId)).toBe(true);
  });

  it("isolates orgs", async () => {
    const foreign: StaffCtx = { orgId: "other-org", staffId: "x", role: "owner" };
    const [job] = await db.select().from(jobCards).limit(1);
    await expect(getJob(db, foreign, job.id)).rejects.toThrow(/not found/);
    const board = await listBoard(db, foreign);
    expect(board.jobs).toHaveLength(0);
  });
});

describe("consent and messaging", () => {
  it("blocks service messages without consent and records opt-outs", async () => {
    const job = await checkIn(db, advisor, {
      ...baseCheckIn,
      consent: {},
      phone: "+919000000105",
      regNo: "MH12ZZ0005",
      odometerKm: 1,
    });
    const msgs = await db.select().from(outbox).where(eq(outbox.refId, job.id));
    expect(msgs[0].status).toBe("blocked_no_consent");
    await setConsentByToken(db, job.token, { service_updates: true, marketing: true });
    await setConsentByToken(db, job.token, { marketing: false });
    const [c] = await db.select().from(customers).where(eq(customers.phone, "+919000000105"));
    expect(c.consentService).toBe(true);
    expect(c.consentMarketing).toBe(false);
    const recs = await db.select().from(consentRecords).where(eq(consentRecords.customerId, c.id));
    expect(recs).toHaveLength(3);
    expect(recs.every((r) => r.noticeVersion && r.channel === "status_page")).toBe(true);
  });

  it("sends offers only to marketing opt-ins", async () => {
    const all = await db.select().from(customers).where(eq(customers.orgId, owner.orgId));
    const res = await sendOffer(db, owner, { title: "Monsoon check-up", body: "Free 20-point check." });
    expect(res.sent).toBe(all.filter((c) => c.consentMarketing).length);
    expect(res.sent + res.skipped).toBe(all.length);
    const msgs = await db.select().from(outbox).where(eq(outbox.refId, res.id));
    const optedIn = new Set(all.filter((c) => c.consentMarketing).map((c) => c.id));
    expect(msgs.every((m) => optedIn.has(m.customerId!))).toBe(true);
  });

  it("sends due reminders once per step and tracks bookings from them", async () => {
    const first = await runReminders(db, advisor);
    expect(first.sent + first.blocked).toBeGreaterThan(0);
    const again = await runReminders(db, advisor);
    expect(again.sent).toBe(0);
    // Customers without consent stay open: the step is not marked as done, so it is counted again.
    expect(again.blocked).toBe(first.blocked);
    const due = (await listDue(db, advisor.orgId)).find((d) => d.state === "overdue")!;
    await createBooking(db, DEMO.slug, {
      phone: due.phone,
      name: due.customerName,
      regNo: due.regNo,
      preferredDate: "2026-12-01",
      note: "",
      consent: {},
      dueId: due.id,
    });
    const dash = await getDashboard(db, owner);
    expect(dash.followUps.bookingsFromReminders).toBe(1);
    expect(dash.month.revenue).toBeGreaterThan(0);
    expect(dash.month.partsMargin).toBeGreaterThan(0);
  });
});

describe("auth", () => {
  it("issues a demo OTP, verifies it once and signs a session", async () => {
    await expect(requestOtp(db, "+919999999999")).rejects.toThrow(/No staff/);
    const { demoCode } = await requestOtp(db, DEMO.owner.phone);
    expect(demoCode).toMatch(/^\d{6}$/);
    await expect(verifyOtp(db, DEMO.owner.phone, demoCode === "000000" ? "111111" : "000000")).rejects.toThrow(/Wrong/);
    const ctx = await verifyOtp(db, DEMO.owner.phone, demoCode!);
    expect(ctx.role).toBe("owner");
    await expect(verifyOtp(db, DEMO.owner.phone, demoCode!)).rejects.toThrow();
    const cookie = signSession(ctx);
    expect(readSession(cookie)).toMatchObject({ role: "owner" });
    expect(readSession(cookie.replace(/.$/, (c) => (c === "A" ? "B" : "A")))).toBeNull();
    expect(readSession(signSession(ctx, 0))).toBeNull();
  });
});
