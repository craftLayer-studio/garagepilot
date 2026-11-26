import { handle, requireStaff } from "@/server/http";
import { DESK, listCustomers } from "@/server/store";

export async function GET() {
  return handle(async () => {
    const { db, ctx } = await requireStaff(DESK);
    return { now: Date.now(), customers: await listCustomers(db, ctx) };
  });
}
