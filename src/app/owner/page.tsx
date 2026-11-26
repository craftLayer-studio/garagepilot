import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { OwnerDashboard } from "@/components/OwnerDashboard";
import { orgs } from "@/server/db/schema";
import { isDemoMode } from "@/server/env";
import { pageStaff } from "@/server/session-page";

export const metadata: Metadata = { title: "Owner dashboard" };

export default async function OwnerPage() {
  const { db, ctx } = await pageStaff(["owner"]);
  const [org] = await db.select({ isDemo: orgs.isDemo }).from(orgs).where(eq(orgs.id, ctx.orgId));
  return <OwnerDashboard isDemo={Boolean(org?.isDemo) && isDemoMode()} />;
}
