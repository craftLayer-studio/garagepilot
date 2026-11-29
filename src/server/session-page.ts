import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "./db/client";
import { SESSION_COOKIE } from "./http";
import { readSession, resolveStaff, type Role } from "./store";

/** For server pages: the signed-in staff member, or a redirect to /login. */
export async function pageStaff(roles?: Role[]) {
  const jar = await cookies(); // read first: marks the page dynamic before any database access
  const db = await getDb();
  const ctx = await resolveStaff(db, readSession(jar.get(SESSION_COOKIE)?.value));
  if (!ctx) redirect("/login");
  if (roles && !roles.includes(ctx.role)) redirect("/app");
  return { db, ctx };
}
