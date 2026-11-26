import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { LoginForm } from "@/components/LoginForm";
import { getDb } from "@/server/db/client";
import { orgs, staff } from "@/server/db/schema";
import { isDemoMode } from "@/server/env";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const db = await getDb();
  const demoStaff = isDemoMode()
    ? await db
        .select({ name: staff.name, phone: staff.phone, role: staff.role })
        .from(staff)
        .innerJoin(orgs, eq(orgs.id, staff.orgId))
        .where(and(eq(orgs.isDemo, true), eq(staff.active, true)))
    : [];
  return <LoginForm demoStaff={demoStaff} />;
}
