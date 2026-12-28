import { sql } from "drizzle-orm";
import { DAY_MS, emptyChecklist, type Checklist } from "@/domain";
import type { DB } from "./db/client";
import { bays, customers, orgs, parts, serviceDues, staff, vehicles, odometerReadings, consentRecords } from "./db/schema";
import { CONSENT_NOTICE_VERSION } from "@/domain";
import {
  addLine,
  addTask,
  assignJob,
  checkIn,
  createInvoice,
  decideLine,
  getPublicJob,
  moveStage,
  recordPayment,
  recordPurchase,
  sendEstimate,
  type StaffCtx,
} from "./store";
import { newId } from "./store/ids";

/** Fictional demo garage. Not a real business. */
export const DEMO = {
  slug: "demo-sahyadri-motors",
  owner: { name: "Sandeep Kulkarni", phone: "+919800000001" },
  advisor: { name: "Imran Shaikh", phone: "+919800000002" },
  mechanics: [
    { name: "Ravi Patil", phone: "+919800000003" },
    { name: "Arjun Jadhav", phone: "+919800000004" },
    { name: "Mahesh Gaikwad", phone: "+919800000005" },
  ],
};

const P = (rupees: number) => Math.round(rupees * 100);
const Q = (n: number) => Math.round(n * 100);

const PARTS = [
  { key: "oil", name: "Engine oil 5W-30 (per litre)", brand: "Castrol", hsn: "27101980", unit: "L", cost: 420, sell: 550, stock: 48, reorder: 12 },
  { key: "oilf", name: "Oil filter", brand: "Bosch", hsn: "84212300", unit: "pc", cost: 210, sell: 320, stock: 18, reorder: 6 },
  { key: "airf", name: "Air filter", brand: "Purolator", hsn: "84213100", unit: "pc", cost: 340, sell: 490, stock: 9, reorder: 5 },
  { key: "cabin", name: "AC cabin filter", brand: "Mahle", hsn: "84213100", unit: "pc", cost: 380, sell: 590, stock: 4, reorder: 5 },
  { key: "padsf", name: "Front brake pads (set)", brand: "Brembo", hsn: "87083000", unit: "set", cost: 1450, sell: 1990, stock: 6, reorder: 3 },
  { key: "plug", name: "Spark plug", brand: "NGK", hsn: "85111000", unit: "pc", cost: 180, sell: 290, stock: 32, reorder: 8 },
  { key: "coolant", name: "Coolant (per litre)", brand: "Prestone", hsn: "38200000", unit: "L", cost: 260, sell: 380, stock: 20, reorder: 6 },
  { key: "wiper", name: "Wiper blade", brand: "Bosch", hsn: "85129000", unit: "pc", cost: 290, sell: 450, stock: 2, reorder: 4 },
  { key: "battery", name: "Battery 35Ah", brand: "Exide", hsn: "85071000", unit: "pc", cost: 3900, sell: 4850, stock: 3, reorder: 2 },
  { key: "chain", name: "Bike chain sprocket kit", brand: "Rolon", hsn: "87149990", unit: "kit", cost: 980, sell: 1350, stock: 5, reorder: 2 },
  { key: "bikeoil", name: "Bike engine oil 10W-30 (per litre)", brand: "Motul", hsn: "27101980", unit: "L", cost: 390, sell: 520, stock: 24, reorder: 8 },
  { key: "clutch", name: "Clutch plate", brand: "Valeo", hsn: "87089300", unit: "pc", cost: 2400, sell: 3300, stock: 2, reorder: 1 },
] as const;

export async function seedIfEmpty(db: DB): Promise<boolean> {
  const rows = await db.select({ id: orgs.id }).from(orgs).limit(1);
  if (rows.length > 0) return false;
  await seedDemo(db);
  return true;
}

export async function resetAll(db: DB): Promise<void> {
  await db.execute(sql`
    TRUNCATE orgs, staff, otp_codes, bays, customers, consent_records, vehicles, odometer_readings, job_cards,
      job_photos, parts, stock_movements, estimate_lines, mechanic_tasks, invoices, payments, service_dues,
      bookings, campaigns, outbox
  `);
}

/** Decide a line the way the customer does: on the amounts the status page shows. */
async function decideAsShown(db: DB, token: string, lineId: string, decision: "approved" | "declined", at: number) {
  const shown = (await getPublicJob(db, token)).lines.find((l) => l.id === lineId);
  if (!shown) throw new Error("Demo line is not on the status page");
  await decideLine(db, token, lineId, decision, shown, at);
}

async function grant(db: DB, orgId: string, customerId: string, service: boolean, marketing: boolean, at: Date) {
  const recs = [
    ...(service ? [{ purpose: "service_updates" }] : []),
    ...(marketing ? [{ purpose: "marketing" }] : []),
  ];
  for (const r of recs) {
    await db.insert(consentRecords).values({
      id: newId(),
      orgId,
      customerId,
      purpose: r.purpose,
      granted: true,
      noticeVersion: CONSENT_NOTICE_VERSION,
      channel: "counter",
      createdAt: at,
    });
  }
}

export async function seedDemo(db: DB, now = Date.now()): Promise<void> {
  const orgId = newId();
  await db.insert(orgs).values({
    id: orgId,
    slug: DEMO.slug,
    name: "Sahyadri Motor Works (Demo)",
    kind: "car",
    gstin: "27AAPFS1234K1Z3",
    address: "Plot 14, Baner Road, near Balewadi Phata",
    city: "Pune",
    stateCode: "27",
    phone: "+919800000001",
    upiVpa: "sahyadrimotors.demo@okaxis",
    isDemo: true,
  });
  const ownerId = newId();
  const advisorId = newId();
  const mechIds = DEMO.mechanics.map(() => newId());
  await db.insert(staff).values([
    { id: ownerId, orgId, role: "owner", ...DEMO.owner },
    { id: advisorId, orgId, role: "advisor", ...DEMO.advisor },
    ...DEMO.mechanics.map((m, i) => ({ id: mechIds[i], orgId, role: "mechanic", ...m })),
  ]);
  const bayIds = Array.from({ length: 6 }, () => newId());
  await db.insert(bays).values(
    bayIds.map((id, i) => ({ id, orgId, name: i < 5 ? `Bay ${i + 1}` : "Wash bay", position: i })),
  );

  const advisor: StaffCtx = { orgId, staffId: advisorId, role: "advisor" };
  const partIds: Record<string, string> = {};
  for (const p of PARTS) {
    const id = newId();
    partIds[p.key] = id;
    await db.insert(parts).values({
      id,
      orgId,
      name: p.name,
      brand: p.brand,
      hsn: p.hsn,
      gstRate: 18,
      unit: p.unit,
      unitCost: P(p.cost),
      sellPrice: P(p.sell),
      stock: 0,
      reorderLevel: Q(p.reorder),
    });
    await recordPurchase(db, advisor, {
      partId: id,
      qty: Q(p.stock),
      unitCost: P(p.cost),
      supplier: p.key === "battery" ? "Shree Battery House, Pune" : "Pune Auto Spares (Demo)",
      reference: `PUR-${1000 + Object.keys(partIds).length}`,
    });
  }

  const ago = (days: number, hours = 0) => now - days * DAY_MS - hours * 3_600_000;
  const check = (items: Partial<Checklist>) => ({ ...emptyChecklist(), ...items }) as Checklist;

  // Historical customers with service due soon (last serviced about a year or a few thousand km ago).
  const dueCustomers = [
    { name: "Priya Deshmukh", phone: "+919822011223", reg: "MH12KJ4410", make: "Maruti Suzuki", model: "Baleno", km: 41200, dueIn: -4, svc: true, mkt: true },
    { name: "Rohan Joshi", phone: "+919860334455", reg: "MH14GH0921", make: "Hyundai", model: "i20", km: 28900, dueIn: 2, svc: true, mkt: false },
    { name: "Kavita Iyer", phone: "+919890556677", reg: "MH12PQ7788", make: "Honda", model: "City", km: 63150, dueIn: 9, svc: true, mkt: true },
    { name: "Aditya Bhosale", phone: "+917030112299", reg: "MH12RS3301", make: "Royal Enfield", model: "Classic 350", km: 17600, dueIn: 13, svc: false, mkt: false, bike: true },
    { name: "Farhan Qureshi", phone: "+918888123456", reg: "MH14AB5566", make: "Tata", model: "Nexon", km: 35400, dueIn: 41, svc: true, mkt: true },
  ];
  for (const d of dueCustomers) {
    const cid = newId();
    const vid = newId();
    const created = new Date(ago(330));
    await db.insert(customers).values({ id: cid, orgId, phone: d.phone, name: d.name, consentService: d.svc, consentMarketing: d.mkt, createdAt: created });
    await grant(db, orgId, cid, d.svc, d.mkt, created);
    await db.insert(vehicles).values({
      id: vid,
      orgId,
      customerId: cid,
      regNo: d.reg,
      kind: d.bike ? "bike" : "car",
      make: d.make,
      model: d.model,
      fuel: "petrol",
      avgDailyKm: d.bike ? 25 : 28,
      lastOdometerKm: d.km,
      lastOdometerAt: created,
    });
    await db.insert(odometerReadings).values({ id: newId(), orgId, vehicleId: vid, km: d.km, readAt: created });
    await db.insert(serviceDues).values({
      id: newId(),
      orgId,
      vehicleId: vid,
      customerId: cid,
      dueAt: new Date(now + d.dueIn * DAY_MS),
      dueKm: d.km + (d.bike ? 3000 : 10000),
      basis: d.dueIn < 20 ? "date" : "km",
    });
  }

  // Delivered jobs earlier this month: revenue, margin, service-due records.
  const delivered = [
    { name: "Meera Kulkarni", phone: "+919545667788", reg: "MH12NB2045", make: "Maruti Suzuki", model: "Swift", km: 52310, days: 9, mech: 0 },
    { name: "Suresh Pawar", phone: "+919763445566", reg: "MH12DE8812", make: "Mahindra", model: "XUV300", km: 38770, days: 5, mech: 1 },
    { name: "Ananya Rao", phone: "+919011223344", reg: "MH14CV6020", make: "Hyundai", model: "Creta", km: 21450, days: 2, mech: 2 },
  ];
  for (const d of delivered) {
    const at = Math.max(ago(d.days), ago(0, 6));
    const job = await checkIn(db, advisor, {
      phone: d.phone,
      name: d.name,
      consent: { service_updates: true, marketing: d.days !== 5 },
      regNo: d.reg,
      kind: "car",
      make: d.make,
      model: d.model,
      fuel: "petrol",
      odometerKm: d.km,
      fuelLevel: "half",
      complaints: ["Periodic service", "AC not cooling enough"],
      checklist: check({ "Engine oil": "attention", "AC cooling": "attention", "Brake pads (front)": "ok" }),
      now: at,
    });
    await assignJob(db, advisor, job.id, { mechanicId: mechIds[d.mech] });
    const l1 = await addLine(db, advisor, job.id, { kind: "part", partId: partIds.oil, qty: Q(3.5) });
    const l2 = await addLine(db, advisor, job.id, { kind: "part", partId: partIds.oilf, qty: Q(1) });
    const l3 = await addLine(db, advisor, job.id, { kind: "part", partId: partIds.cabin, qty: Q(1) });
    const l4 = await addLine(db, advisor, job.id, { kind: "labour", description: "Periodic service labour", qty: Q(1), unitPrice: P(1200) });
    const l5 = await addLine(db, advisor, job.id, { kind: "part", partId: partIds.padsf, qty: Q(1) });
    await sendEstimate(db, advisor, job.id, at + 3_600_000);
    for (const l of [l1, l2, l3, l4]) await decideAsShown(db, job.token, l.id, "approved", at + 2 * 3_600_000);
    await decideAsShown(db, job.token, l5.id, "declined", at + 2 * 3_600_000);
    await moveStage(db, advisor, job.id, "in_repair", at + 3 * 3_600_000);
    await moveStage(db, advisor, job.id, "ready", at + 6 * 3_600_000);
    const inv = await createInvoice(db, advisor, job.id, at + 6 * 3_600_000);
    await recordPayment(db, advisor, inv.id, { mode: d.days === 5 ? "cash" : "upi", amount: inv.grandTotal, reference: d.days === 5 ? undefined : "UPI demo ref" });
    await moveStage(db, advisor, job.id, "delivered", at + 7 * 3_600_000);
  }

  // Open jobs across the board.
  const open = [
    { name: "Neha Agarwal", phone: "+919850123987", reg: "MH12AB1234", make: "Maruti Suzuki", model: "Swift Dzire", km: 46880, stage: "awaiting_approval", bay: 0, mech: 0, complaints: ["Noise from front wheels while braking", "Periodic service due"] },
    { name: "Vikram Sethi", phone: "+919921778899", reg: "MH12XY9087", make: "Honda", model: "Amaze", km: 71020, stage: "in_repair", bay: 1, mech: 1, complaints: ["Clutch slipping", "Battery weak in mornings"] },
    { name: "Pooja Nair", phone: "+918149556600", reg: "MH14EF3412", make: "Kia", model: "Seltos", km: 18990, stage: "washing", bay: 5, mech: 2, complaints: ["Full wash and interior cleaning"] },
    { name: "Rahul Chavan", phone: "+919404332211", reg: "MH12GT5544", make: "Bajaj", model: "Pulsar 150", km: 22340, stage: "checked_in", bay: null, mech: null, complaints: ["Chain noise", "Oil change"], bike: true },
    { name: "Sunita Mehta", phone: "+919767889900", reg: "MH12LM6655", make: "Toyota", model: "Innova Crysta", km: 98410, stage: "ready", bay: 2, mech: 0, complaints: ["Wiper not clearing", "Coolant top-up"] },
  ] as const;
  for (const [i, o] of open.entries()) {
    const at = ago(0, 7 - i);
    const job = await checkIn(db, advisor, {
      phone: o.phone,
      name: o.name,
      consent: { service_updates: true, marketing: i % 2 === 0 },
      regNo: o.reg,
      kind: "bike" in o ? "bike" : "car",
      make: o.make,
      model: o.model,
      fuel: "petrol",
      odometerKm: o.km,
      fuelLevel: "quarter",
      complaints: [...o.complaints],
      checklist: check({ "Brake pads (front)": i === 0 ? "urgent" : "ok", "Tyres and pressure": "ok", Battery: i === 1 ? "urgent" : "ok" }),
      promisedAt: now + (4 + i) * 3_600_000,
      now: at,
    });
    if (o.bay !== null || o.mech !== null) {
      await assignJob(db, advisor, job.id, {
        bayId: o.bay !== null ? bayIds[o.bay] : undefined,
        mechanicId: o.mech !== null ? mechIds[o.mech] : undefined,
      });
    }
    if (o.stage === "checked_in") continue;
    if (i === 0) {
      await moveStage(db, advisor, job.id, "inspection", at + 1_800_000);
      await addLine(db, advisor, job.id, { kind: "part", partId: partIds.padsf, qty: Q(1) });
      await addLine(db, advisor, job.id, { kind: "labour", description: "Brake pad replacement and disc cleaning", qty: Q(1), unitPrice: P(450) });
      await addLine(db, advisor, job.id, { kind: "part", partId: partIds.oil, qty: Q(3.5) });
      await addLine(db, advisor, job.id, { kind: "part", partId: partIds.oilf, qty: Q(1) });
      await addLine(db, advisor, job.id, { kind: "labour", description: "Periodic service labour", qty: Q(1), unitPrice: P(1200) });
      await addLine(db, advisor, job.id, { kind: "part", partId: partIds.wiper, qty: Q(2) });
      await sendEstimate(db, advisor, job.id, at + 3_600_000);
      await addTask(db, advisor, job.id, { title: "Inspect front brakes and discs", mechanicId: mechIds[0] });
      continue;
    }
    const lines =
      i === 1
        ? [
            await addLine(db, advisor, job.id, { kind: "part", partId: partIds.clutch, qty: Q(1) }),
            await addLine(db, advisor, job.id, { kind: "labour", description: "Clutch overhaul", qty: Q(1), unitPrice: P(2500) }),
            await addLine(db, advisor, job.id, { kind: "part", partId: partIds.battery, qty: Q(1) }),
          ]
        : i === 2
          ? [await addLine(db, advisor, job.id, { kind: "labour", description: "Foam wash and interior vacuum", qty: Q(1), unitPrice: P(799) })]
          : [
              await addLine(db, advisor, job.id, { kind: "part", partId: partIds.wiper, qty: Q(2) }),
              await addLine(db, advisor, job.id, { kind: "part", partId: partIds.coolant, qty: Q(2) }),
              await addLine(db, advisor, job.id, { kind: "labour", description: "Wiper fitting and coolant top-up", qty: Q(1), unitPrice: P(300) }),
            ];
    await sendEstimate(db, advisor, job.id, at + 1_800_000);
    for (const l of lines) await decideAsShown(db, job.token, l.id, "approved", at + 2_700_000);
    await moveStage(db, advisor, job.id, "in_repair", at + 3_600_000);
    if (i === 1) {
      await addTask(db, advisor, job.id, { title: "Remove gearbox and replace clutch plate", mechanicId: mechIds[1] });
      await addTask(db, advisor, job.id, { title: "Fit new battery and check alternator", mechanicId: mechIds[1] });
    }
    if (i === 2) await moveStage(db, advisor, job.id, "washing", at + 5_400_000);
    if (i === 4) {
      await moveStage(db, advisor, job.id, "ready", at + 5_400_000);
      await createInvoice(db, advisor, job.id, at + 5_400_000);
    }
  }
}
