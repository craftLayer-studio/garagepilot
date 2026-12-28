import { desc, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createMemoryDb, type DB } from "../db/client";
import { otpCodes } from "../db/schema";
import { makeGarage, type TestGarage } from "../test-garage";
import { requestOtp, verifyOtp } from ".";
import { hashCode } from "./auth";

let db: DB;
let demo: TestGarage;
const NOW = Date.UTC(2026, 11, 29, 6);

beforeAll(async () => {
  db = await createMemoryDb();
  demo = await makeGarage(db, { isDemo: true });
});

/** Ask for a code, then set it to a known one: a real garage never gets to see its code on screen. */
async function knownCode(phone: string, code: string, now: number) {
  const res = await requestOtp(db, phone, now);
  const [row] = await db.select().from(otpCodes).where(eq(otpCodes.phone, phone)).orderBy(desc(otpCodes.createdAt)).limit(1);
  await db.update(otpCodes).set({ codeHash: hashCode(phone, code) }).where(eq(otpCodes.id, row.id));
  return res;
}

describe("one-time codes", () => {
  it("shows the code on screen for the demo garage only", async () => {
    const real = await makeGarage(db);
    expect((await requestOtp(db, demo.ownerPhone, NOW)).demoCode).toMatch(/^\d{6}$/);
    expect((await requestOtp(db, real.ownerPhone, NOW)).demoCode).toBeUndefined();
  });

  it("accepts only the newest code of a real garage, also after the newest was used", async () => {
    const { ownerPhone } = await makeGarage(db);
    await knownCode(ownerPhone, "111111", NOW);
    await knownCode(ownerPhone, "222222", NOW + 1_000);
    await expect(verifyOtp(db, ownerPhone, "111111", NOW + 2_000)).rejects.toMatchObject({ status: 401 });
    expect((await verifyOtp(db, ownerPhone, "222222", NOW + 2_000)).role).toBe("owner");
    await expect(verifyOtp(db, ownerPhone, "111111", NOW + 3_000)).rejects.toMatchObject({ status: 401 });
  });

  it("counts every guess, also guesses made at the same moment", async () => {
    const { ownerPhone } = await makeGarage(db);
    await knownCode(ownerPhone, "333333", NOW);
    await Promise.allSettled(Array.from({ length: 12 }, () => verifyOtp(db, ownerPhone, "000000", NOW)));
    const [row] = await db.select().from(otpCodes).where(eq(otpCodes.phone, ownerPhone));
    expect(row.attempts).toBe(5);
    await expect(verifyOtp(db, ownerPhone, "333333", NOW)).rejects.toMatchObject({ status: 429 });
  });

  it("lets several visitors use the same demo number at once", async () => {
    const codes = [];
    for (let i = 0; i < 7; i++) codes.push((await requestOtp(db, demo.ownerPhone, NOW + 60_000 + i)).demoCode as string);
    expect((await verifyOtp(db, demo.ownerPhone, codes[0], NOW + 61_000)).role).toBe("owner");
    await expect(verifyOtp(db, demo.ownerPhone, codes[0], NOW + 61_000)).rejects.toMatchObject({ status: 401 });
    expect((await verifyOtp(db, demo.ownerPhone, codes[6], NOW + 61_000)).role).toBe("owner");
  });
});
