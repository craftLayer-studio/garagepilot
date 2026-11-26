import { handle, int, optStr, readBody, requireStaff, str } from "@/server/http";
import { getSettings, OWNER, updateSettings } from "@/server/store";

export async function GET() {
  return handle(async () => {
    const { db, ctx } = await requireStaff(OWNER);
    return getSettings(db, ctx);
  });
}

export async function PUT(request: Request) {
  return handle(async () => {
    const { db, ctx } = await requireStaff(OWNER);
    const body = await readBody(request);
    return updateSettings(db, ctx, {
      name: str(body, "name", 80),
      address: optStr(body, "address", 200) ?? "",
      city: optStr(body, "city", 60) ?? "",
      phone: optStr(body, "phone", 20) ?? "",
      gstin: optStr(body, "gstin", 15)?.toUpperCase() ?? null,
      upiVpa: optStr(body, "upiVpa", 80) ?? null,
      serviceIntervalKm: int(body, "serviceIntervalKm", 500, 50000),
      serviceIntervalMonths: int(body, "serviceIntervalMonths", 1, 36),
    });
  });
}
