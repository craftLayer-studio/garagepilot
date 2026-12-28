import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import type { DB } from "../db/client";
import { orgs, otpCodes, staff } from "../db/schema";
import { isDemoMode, sessionSecret } from "../env";
import { ROLES, type Role, type StaffCtx } from "./context";
import { StoreError } from "./errors";
import { newId } from "./ids";

const OTP_TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;
/** Live codes checked for a demo phone, which many visitors share. */
const MAX_DEMO_CODES = 20;
export const SESSION_TTL_MS = 12 * 60 * 60_000;

export const hashCode = (phone: string, code: string) => createHash("sha256").update(`${phone}:${code}:${sessionSecret()}`).digest("hex");

/** A staff phone of the demo garage while demo mode is on: public, shared by every visitor, its code is shown on screen. */
async function isSharedDemoPhone(db: DB, phone: string): Promise<boolean> {
  if (!isDemoMode()) return false;
  const [member] = await db
    .select({ isDemo: orgs.isDemo })
    .from(staff)
    .innerJoin(orgs, eq(orgs.id, staff.orgId))
    .where(and(eq(staff.phone, phone), eq(staff.active, true)));
  return Boolean(member?.isDemo);
}

/**
 * Start sign-in. In demo mode the code is returned so the UI can show it, labelled as demo, but only for
 * the demo garage's own staff: showing a code proves nothing about who holds the phone.
 */
export async function requestOtp(db: DB, phone: string, now = Date.now()) {
  const [member] = await db.select().from(staff).where(and(eq(staff.phone, phone), eq(staff.active, true)));
  if (!member) throw new StoreError(404, "No staff account uses this number");
  const sharedDemoPhone = await isSharedDemoPhone(db, phone);
  // Visitors share a demo phone, so a limit per phone would lock everyone out; the route limits those per IP.
  if (!sharedDemoPhone) {
    const recent = await db
      .select()
      .from(otpCodes)
      .where(and(eq(otpCodes.phone, phone), gte(otpCodes.createdAt, new Date(now - 10 * 60_000))));
    if (recent.length >= 5) throw new StoreError(429, "Too many codes requested. Try again in 10 minutes");
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.insert(otpCodes).values({
    id: newId(),
    phone,
    codeHash: hashCode(phone, code),
    expiresAt: new Date(now + OTP_TTL_MS),
    createdAt: new Date(now),
  });
  return { demoCode: sharedDemoPhone ? code : undefined };
}

export async function verifyOtp(db: DB, phone: string, code: string, now = Date.now()): Promise<StaffCtx & { name: string }> {
  // Only the newest code counts, used or not, so older codes never come back to life. On a shared demo
  // phone every live code works: two visitors can ask for codes a second apart.
  const sharedDemoPhone = await isSharedDemoPhone(db, phone);
  // Read in a transaction: Hyperdrive may answer other reads from its cache and miss the newest code.
  const newest = await db.transaction((tx) =>
    tx
      .select()
      .from(otpCodes)
      .where(eq(otpCodes.phone, phone))
      .orderBy(desc(otpCodes.createdAt))
      .limit(sharedDemoPhone ? MAX_DEMO_CODES : 1),
  );
  const live = newest.filter((o) => o.usedAt === null && o.expiresAt.getTime() >= now);
  if (live.length === 0) throw new StoreError(401, "Code expired. Request a new one");
  if (!sharedDemoPhone) {
    // Count the guess before looking at the code, in one statement, so parallel guesses cannot share an attempt.
    const counted = await db
      .update(otpCodes)
      .set({ attempts: sql`${otpCodes.attempts} + 1` })
      .where(and(eq(otpCodes.id, live[0].id), lt(otpCodes.attempts, MAX_ATTEMPTS)))
      .returning({ id: otpCodes.id });
    if (counted.length === 0) throw new StoreError(429, "Too many wrong attempts. Request a new code");
  }
  const given = Buffer.from(hashCode(phone, code), "hex");
  const otp = live.find((o) => {
    const expected = Buffer.from(o.codeHash, "hex");
    return expected.length === given.length && timingSafeEqual(expected, given);
  });
  if (!otp) throw new StoreError(401, "Wrong code");
  const used = await db
    .update(otpCodes)
    .set({ usedAt: new Date(now) })
    .where(and(eq(otpCodes.id, otp.id), isNull(otpCodes.usedAt)))
    .returning({ id: otpCodes.id });
  if (used.length === 0) throw new StoreError(401, "Code expired. Request a new one");
  const [member] = await db.select().from(staff).where(and(eq(staff.phone, phone), eq(staff.active, true)));
  if (!member) throw new StoreError(401, "Account disabled");
  return { orgId: member.orgId, staffId: member.id, role: member.role as Role, name: member.name };
}

/** Session cookie value: base64url(JSON payload).HMAC-SHA256 signature. */
export function signSession(ctx: StaffCtx, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ o: ctx.orgId, s: ctx.staffId, r: ctx.role, e: now + SESSION_TTL_MS })).toString("base64url");
  const sig = createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function readSession(value: string | undefined, now = Date.now()): StaffCtx | null {
  if (!value) return null;
  const [payload, sig] = value.split(".");
  if (!payload || !sig) return null;
  const expected = createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(payload, "base64url").toString()) as { o: string; s: string; r: Role; e: number };
    if (typeof p.e !== "number" || p.e < now || !ROLES.includes(p.r)) return null;
    return { orgId: p.o, staffId: p.s, role: p.r };
  } catch {
    return null;
  }
}

/** Re-check the session against the database (staff still active, role unchanged). */
export async function resolveStaff(db: DB, ctx: StaffCtx | null) {
  if (!ctx) return null;
  const [m] = await db.select().from(staff).where(and(eq(staff.id, ctx.staffId), eq(staff.orgId, ctx.orgId), eq(staff.active, true)));
  if (!m) return null;
  return { orgId: m.orgId, staffId: m.id, role: m.role as Role, name: m.name };
}
