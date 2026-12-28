import type { DB } from "./db/client";
import { orgs, parts, staff } from "./db/schema";
import { checkIn, decideLine, getPublicJob, type CheckInInput, type StaffCtx } from "./store";
import { newId } from "./store/ids";

/** Test helpers: a small garage without the demo data. Not used by the app. */
export const VALID_GSTIN = "27ABCDE1234F1Z5";

let serial = 0;
const nextPhone = (prefix: string) => `+91${prefix}${String(++serial).padStart(10 - prefix.length, "0")}`;

export interface TestGarage {
  orgId: string;
  slug: string;
  owner: StaffCtx;
  advisor: StaffCtx;
  mechanic: StaffCtx;
  ownerPhone: string;
  partId: string;
}

export async function makeGarage(db: DB, o: { gstin?: string | null; isDemo?: boolean } = {}): Promise<TestGarage> {
  const orgId = newId();
  const slug = `garage-${orgId}`;
  await db.insert(orgs).values({ id: orgId, slug, name: "Test Garage", gstin: o.gstin ?? null, isDemo: o.isDemo ?? false, phone: "+919800009999", upiVpa: "test.garage@okaxis" });
  const member = async (role: StaffCtx["role"], phone = nextPhone("97")): Promise<StaffCtx> => {
    const staffId = newId();
    await db.insert(staff).values({ id: staffId, orgId, name: `Test ${role}`, phone, role });
    return { orgId, staffId, role };
  };
  const ownerPhone = nextPhone("97");
  const partId = newId();
  await db.insert(parts).values({ id: partId, orgId, name: "Brake pads", hsn: "8708", unitCost: 70_000, sellPrice: 100_000, stock: 1_000 });
  return { orgId, slug, ownerPhone, partId, owner: await member("owner", ownerPhone), advisor: await member("advisor"), mechanic: await member("mechanic") };
}

export async function makeJob(db: DB, g: TestGarage, o: Partial<CheckInInput> = {}) {
  const phone = o.phone ?? nextPhone("90");
  const regNo = o.regNo ?? `MH12T${String(++serial).padStart(4, "0")}`;
  const job = await checkIn(db, g.advisor, {
    phone,
    name: "Asha Test",
    consent: { service_updates: true, marketing: false },
    regNo,
    kind: "car",
    make: "Maruti Suzuki",
    model: "Alto",
    fuel: "petrol",
    odometerKm: 20_000,
    fuelLevel: "half",
    complaints: ["Brake noise"],
    checklist: {},
    ...o,
  });
  return { ...job, phone, regNo };
}

/** Decide a line the way the customer does: on the amounts the status page shows. */
export async function decideAsShown(db: DB, token: string, lineId: string, decision: "approved" | "declined") {
  const shown = (await getPublicJob(db, token)).lines.find((l) => l.id === lineId);
  if (!shown) throw new Error("The line is not on the customer page");
  return decideLine(db, token, lineId, decision, shown);
}
