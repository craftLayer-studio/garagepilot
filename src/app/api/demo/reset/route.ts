import { cookies } from "next/headers";
import { handle, requireStaff, SESSION_COOKIE } from "@/server/http";
import { isDemoMode } from "@/server/env";
import { resetAll, seedDemo } from "@/server/seed";
import { OWNER, StoreError } from "@/server/store";

export async function POST() {
  return handle(async () => {
    if (!isDemoMode()) throw new StoreError(404, "Not found");
    const { db } = await requireStaff(OWNER);
    await resetAll(db);
    await seedDemo(db);
    (await cookies()).delete(SESSION_COOKIE);
    return { ok: true };
  });
}
