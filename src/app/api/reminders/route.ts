import { handle, requireStaff } from "@/server/http";
import { DESK, listBookings, listDue, runReminders } from "@/server/store";

export async function GET() {
  return handle(async () => {
    const { db, ctx } = await requireStaff(DESK);
    return { now: Date.now(), due: await listDue(db, ctx.orgId), bookings: await listBookings(db, ctx) };
  });
}

export async function POST() {
  return handle(async () => {
    const { db, ctx } = await requireStaff(DESK);
    return runReminders(db, ctx);
  });
}
