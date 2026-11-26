import { handle, requireStaff } from "@/server/http";
import { getDashboard, OWNER } from "@/server/store";

export async function GET() {
  return handle(async () => {
    const { db, ctx } = await requireStaff(OWNER);
    return getDashboard(db, ctx);
  });
}
