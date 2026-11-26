import { eq } from "drizzle-orm";
import { StaffShell } from "@/components/StaffShell";
import { orgs } from "@/server/db/schema";
import { pageStaff } from "@/server/session-page";

export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  const { db, ctx } = await pageStaff(["owner"]);
  const [org] = await db.select({ isDemo: orgs.isDemo }).from(orgs).where(eq(orgs.id, ctx.orgId));
  return (
    <StaffShell role={ctx.role} name={ctx.name} isDemo={org?.isDemo ?? false}>
      {children}
    </StaffShell>
  );
}
