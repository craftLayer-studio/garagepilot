import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gte, isNull } from "drizzle-orm";
import type { DB } from "../db/client";
import { otpCodes, staff } from "../db/schema";
import { isDemoMode, sessionSecret } from "../env";
import { ROLES, type Role, type StaffCtx } from "./context";
import { StoreError } from "./errors";
import { newId } from "./ids";

const OTP_TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;
export const SESSION_TTL_MS = 12 * 60 * 60_000;

const hashCode = (phone: string, code: string) => createHash("sha256").update(`${phone}:${code}:${sessionSecret()}`).digest("hex");

/** Start sign-in. In demo mode the code is returned so the UI can show it, labelled as demo. */
export async function requestOtp(db: DB, phone: string, now = Date.now()) {
  const [member] = await db.select().from(staff).where(and(eq(staff.phone, phone), eq(staff.active, true)));
  if (!member) throw new StoreError(404, "No staff account uses this number");
  const recent = await db
    .select()
    .from(otpCodes)
    .where(and(eq(otpCodes.phone, phone), gte(otpCodes.createdAt, new Date(now - 10 * 60_000))));
  if (recent.length >= 5) throw new StoreError(429, "Too many codes requested. Try again in 10 minutes");
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.insert(otpCodes).values({
    id: newId(),
    phone,
    codeHash: hashCode(phone, code),
    expiresAt: new Date(now + OTP_TTL_MS),
    createdAt: new Date(now),
  });
  return { sent: true, demoCode: isDemoMode() ? code : undefined };
}

export async function verifyOtp(db: DB, phone: string, code: string, now = Date.now()): Promise<StaffCtx & { name: string }> {
  const [otp] = await db
    .select()
    .from(otpCodes)
    .where(and(eq(otpCodes.phone, phone), isNull(otpCodes.usedAt)))
    .orderBy(desc(otpCodes.createdAt))
    .limit(1);
  if (!otp || otp.expiresAt.getTime() < now) throw new StoreError(401, "Code expired. Request a new one");
  if (otp.attempts >= MAX_ATTEMPTS) throw new StoreError(429, "Too many wrong attempts. Request a new code");
  const a = Buffer.from(otp.codeHash, "hex");
  const b = Buffer.from(hashCode(phone, code), "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    await db.update(otpCodes).set({ attempts: otp.attempts + 1 }).where(eq(otpCodes.id, otp.id));
    throw new StoreError(401, "Wrong code");
  }
  await db.update(otpCodes).set({ usedAt: new Date(now) }).where(eq(otpCodes.id, otp.id));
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
