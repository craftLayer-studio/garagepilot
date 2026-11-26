import { handle, oneOf, readBody, requireStaff } from "@/server/http";
import { BOOKING_STATUSES, DESK, updateBooking } from "@/server/store";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { db, ctx } = await requireStaff(DESK);
    const body = await readBody(request);
    return updateBooking(db, ctx, (await params).id, oneOf(body, "status", BOOKING_STATUSES));
  });
}
