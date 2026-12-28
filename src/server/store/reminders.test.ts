import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { DAY_MS } from "@/domain";
import { createMemoryDb, type DB } from "../db/client";
import { bookings, consentRecords, customers, outbox, serviceDues, vehicles } from "../db/schema";
import { makeGarage, type TestGarage } from "../test-garage";
import { createBooking, listDue, runReminders, sendOffer, updateBooking } from ".";
import { newId } from "./ids";

let db: DB;
let g: TestGarage;
const NOW = Date.UTC(2026, 11, 29, 6);

beforeEach(async () => {
  db ??= await createMemoryDb();
  g = await makeGarage(db);
});

async function dueVehicle(consentService: boolean, dueAt = NOW + 10 * DAY_MS) {
  const customerId = newId();
  const vehicleId = newId();
  const dueId = newId();
  const phone = `+9190001${customerId.replace(/\D/g, "").padEnd(5, "0").slice(0, 5)}`;
  await db.insert(customers).values({ id: customerId, orgId: g.orgId, phone, name: "Asha", consentService });
  await db.insert(vehicles).values({ id: vehicleId, orgId: g.orgId, customerId, regNo: `MH12${vehicleId.slice(0, 6)}` });
  await db.insert(serviceDues).values({ id: dueId, orgId: g.orgId, vehicleId, customerId, dueAt: new Date(dueAt), dueKm: 30_000, basis: "date" });
  return { customerId, dueId, phone };
}

const steps = async (dueId: string) => (await listDue(db, g.orgId, NOW)).find((d) => d.id === dueId)?.remindersSent;
const allow = (id: string) => db.update(customers).set({ consentService: true }).where(eq(customers.id, id));

describe("service reminders", () => {
  it("does not mark a blocked reminder as done, logs it once, and prepares it after consent", async () => {
    const d = await dueVehicle(false);
    expect(await runReminders(db, g.advisor, NOW)).toEqual({ sent: 0, blocked: 1 });
    expect(await steps(d.dueId)).toEqual([]);
    expect(await runReminders(db, g.advisor, NOW)).toEqual({ sent: 0, blocked: 1 });
    expect(await db.select().from(outbox).where(eq(outbox.refId, d.dueId))).toHaveLength(1);

    await allow(d.customerId);
    expect(await runReminders(db, g.advisor, NOW)).toEqual({ sent: 1, blocked: 0 });
    expect(await steps(d.dueId)).toEqual(["15d"]);
    expect(await runReminders(db, g.advisor, NOW)).toEqual({ sent: 0, blocked: 0 });
  });

  it("does not believe steps an older version marked although the message was blocked", async () => {
    const d = await dueVehicle(false);
    await runReminders(db, g.advisor, NOW);
    await db.update(serviceDues).set({ remindersSent: ["15d"] }).where(eq(serviceDues.id, d.dueId));
    expect(await steps(d.dueId)).toEqual([]);
    await allow(d.customerId);
    expect((await runReminders(db, g.advisor, NOW)).sent).toBe(1);
  });

  it("prepares each step once when the button is tapped twice", async () => {
    const d = await dueVehicle(true);
    const [a, b] = await Promise.all([runReminders(db, g.advisor, NOW), runReminders(db, g.advisor, NOW)]);
    expect(a.sent + b.sent).toBe(1);
    expect(await db.select().from(outbox).where(eq(outbox.refId, d.dueId))).toHaveLength(1);
  });

  it("does not promise that a reply does something", async () => {
    await db.insert(customers).values({ id: newId(), orgId: g.orgId, phone: "+919000199999", name: "Offer", consentMarketing: true });
    const { id } = await sendOffer(db, g.owner, { title: "Monsoon check", body: "Free wash." });
    const [m] = await db.select().from(outbox).where(eq(outbox.refId, id));
    expect(m.body).not.toMatch(/reply/i);
  });
});

describe("public booking form", () => {
  const form = (phone: string, consent = {}) => ({ phone, name: "Somebody Else", regNo: "MH12AB0001", preferredDate: "2027-01-02", note: "", consent });

  it("does not touch the name or consent of a phone that is already saved", async () => {
    const yes = await dueVehicle(true);
    await createBooking(db, g.slug, form(yes.phone, { service_updates: false, marketing: true }));
    const no = await dueVehicle(false);
    await createBooking(db, g.slug, form(no.phone, { service_updates: true, marketing: true }));
    const rows = await db.select().from(customers).where(eq(customers.orgId, g.orgId));
    const byId = (id: string) => rows.find((c) => c.id === id);
    expect(byId(yes.customerId)).toMatchObject({ name: "Asha", consentService: true, consentMarketing: false });
    expect(byId(no.customerId)).toMatchObject({ name: "Asha", consentService: false, consentMarketing: false });
    expect(await db.select().from(consentRecords).where(eq(consentRecords.orgId, g.orgId))).toHaveLength(0);
    expect(rows).toHaveLength(2);
  });

  it("answers the same for a new and a saved phone, and records consent for a new one", async () => {
    const saved = await dueVehicle(true);
    const a = await createBooking(db, g.slug, form(saved.phone));
    const b = await createBooking(db, g.slug, form("+919000188888", { service_updates: true }));
    expect(Object.keys(a)).toEqual(["id"]);
    expect(Object.keys(b)).toEqual(["id"]);
    const [c] = await db.select().from(customers).where(eq(customers.phone, "+919000188888"));
    expect(c).toMatchObject({ name: "Somebody Else", consentService: true, consentMarketing: false });
  });

  it("creates one customer when a new phone books twice at once", async () => {
    await Promise.all([1, 2].map(() => createBooking(db, g.slug, form("+919000177777"))));
    expect(await db.select().from(customers).where(eq(customers.phone, "+919000177777"))).toHaveLength(1);
  });

  it("does not reopen a finished service due from an old reminder link", async () => {
    const d = await dueVehicle(true);
    await db.update(serviceDues).set({ status: "done" }).where(eq(serviceDues.id, d.dueId));
    await createBooking(db, g.slug, { ...form(d.phone), dueId: d.dueId });
    expect((await db.select().from(serviceDues).where(eq(serviceDues.id, d.dueId)))[0].status).toBe("done");
  });

  it("confirms a booking once", async () => {
    const d = await dueVehicle(true);
    const { id } = await createBooking(db, g.slug, form(d.phone));
    await Promise.all([1, 2].map(() => updateBooking(db, g.advisor, id, "confirmed")));
    const msgs = await db.select().from(outbox).where(eq(outbox.refId, id));
    expect(msgs.filter((m) => m.template === "booking_confirmed")).toHaveLength(1);
    expect((await db.select().from(bookings).where(eq(bookings.id, id)))[0].status).toBe("confirmed");
  });
});
