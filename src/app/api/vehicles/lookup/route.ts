import { normalizeRegNo } from "@/domain";
import { BadRequest, handle, requireStaff } from "@/server/http";
import { DESK, lookupVehicle } from "@/server/store";

export async function GET(request: Request) {
  return handle(async () => {
    const { db, ctx } = await requireStaff(DESK);
    const reg = normalizeRegNo(new URL(request.url).searchParams.get("reg") ?? "");
    if (!reg) throw new BadRequest("Registration number looks wrong");
    return { result: await lookupVehicle(db, ctx, reg) };
  });
}
