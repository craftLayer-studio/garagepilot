import { cookies } from "next/headers";
import { getDb, type DB } from "./db/client";
import { readSession, resolveStaff, StoreError, type Role, type StaffCtx } from "./store";
import { rateLimit } from "./rate-limit";

export const SESSION_COOKIE = "gp_session";

export class BadRequest extends Error {
  readonly status = 400;
}

/** Run a handler and turn the result or a StoreError/BadRequest into a JSON response. */
export async function handle(fn: () => unknown): Promise<Response> {
  try {
    return Response.json(await fn(), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof StoreError || err instanceof BadRequest) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    console.error(err);
    return Response.json({ error: "Something went wrong" }, { status: 500 });
  }
}

/** Signed-in staff for this request, re-checked against the database. Throws 401/403. */
export async function requireStaff(roles?: Role[]): Promise<{ db: DB; ctx: StaffCtx & { name: string } }> {
  const db = await getDb();
  const jar = await cookies();
  const ctx = await resolveStaff(db, readSession(jar.get(SESSION_COOKIE)?.value));
  if (!ctx) throw new StoreError(401, "Please sign in");
  if (roles && !roles.includes(ctx.role)) throw new StoreError(403, "You do not have permission for this action");
  return { db, ctx };
}

/** Rate-limit a public endpoint by client IP. */
export function limitPublic(request: Request, bucket: string, max = 30, windowMs = 60_000): void {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
  if (!rateLimit(`${bucket}:${ip}`, max, windowMs)) throw new StoreError(429, "Too many requests. Please wait a minute");
}

const MAX_BODY_BYTES = 32_000;

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new BadRequest("Request too large");
  let value: unknown;
  try {
    value = text ? JSON.parse(text) : {};
  } catch {
    throw new BadRequest("Body must be JSON");
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new BadRequest("Body must be a JSON object");
  return value as Record<string, unknown>;
}

export function str(body: Record<string, unknown>, key: string, max = 200): string {
  const v = body[key];
  if (typeof v !== "string" || v.trim().length === 0 || v.length > max) throw new BadRequest(`${key} is required (up to ${max} characters)`);
  return v.trim();
}

export function optStr(body: Record<string, unknown>, key: string, max = 500): string | undefined {
  const v = body[key];
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string" || v.length > max) throw new BadRequest(`${key} must be text up to ${max} characters`);
  return v.trim();
}

export function int(body: Record<string, unknown>, key: string, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const v = body[key];
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) throw new BadRequest(`${key} must be a whole number from ${min} to ${max}`);
  return v;
}

export function optInt(body: Record<string, unknown>, key: string, min = 0, max = Number.MAX_SAFE_INTEGER): number | undefined {
  if (body[key] === undefined || body[key] === null) return undefined;
  return int(body, key, min, max);
}

/** Rupees (number, up to 2 decimals) from the client, converted to integer paise. */
export function rupeesToPaise(body: Record<string, unknown>, key: string, max = 10_000_000): number {
  const v = body[key];
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > max) throw new BadRequest(`${key} must be an amount in rupees`);
  const p = Math.round(v * 100);
  if (Math.abs(p - v * 100) > 1e-6) throw new BadRequest(`${key} can have at most two decimals`);
  return p;
}

export function bool(body: Record<string, unknown>, key: string): boolean | undefined {
  const v = body[key];
  if (v === undefined) return undefined;
  if (typeof v !== "boolean") throw new BadRequest(`${key} must be true or false`);
  return v;
}

export function oneOf<T extends string>(body: Record<string, unknown>, key: string, allowed: readonly T[]): T {
  const v = body[key];
  if (typeof v !== "string" || !allowed.includes(v as T)) throw new BadRequest(`${key} must be one of ${allowed.join(", ")}`);
  return v as T;
}

export function strList(body: Record<string, unknown>, key: string, maxItems = 20, maxLen = 300): string[] {
  const v = body[key];
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > maxItems) throw new BadRequest(`${key} must be a list of up to ${maxItems}`);
  return v.map((x) => {
    if (typeof x !== "string" || x.length > maxLen) throw new BadRequest(`${key} items must be text`);
    return x.trim();
  }).filter(Boolean);
}
