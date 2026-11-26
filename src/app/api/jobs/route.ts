import { FUEL_LEVELS, MAX_ODOMETER_KM, normalizeIndianPhone, normalizeRegNo, parseChecklist, VEHICLE_KINDS } from "@/domain";
import { BadRequest, bool, handle, int, oneOf, optInt, optStr, readBody, requireStaff, str, strList } from "@/server/http";
import { checkIn, DESK, listHistory } from "@/server/store";

export async function GET() {
  return handle(async () => {
    const { db, ctx } = await requireStaff(DESK);
    return { jobs: await listHistory(db, ctx) };
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const { db, ctx } = await requireStaff(DESK);
    const body = await readBody(request);
    const phone = normalizeIndianPhone(str(body, "phone", 20));
    if (!phone) throw new BadRequest("Enter a valid 10-digit Indian mobile number");
    const regNo = normalizeRegNo(str(body, "regNo", 20));
    if (!regNo) throw new BadRequest("Registration number looks wrong (for example MH12AB1234)");
    const complaints = strList(body, "complaints", 10, 300);
    if (complaints.length === 0) throw new BadRequest("Add at least one complaint or service request");
    const consent = typeof body.consent === "object" && body.consent ? (body.consent as Record<string, unknown>) : {};
    return checkIn(db, ctx, {
      phone,
      name: str(body, "name", 80),
      consent: { service_updates: bool(consent, "service_updates") ?? false, marketing: bool(consent, "marketing") ?? false },
      regNo,
      kind: oneOf(body, "kind", VEHICLE_KINDS),
      make: optStr(body, "make", 40) ?? "",
      model: optStr(body, "model", 40) ?? "",
      fuel: oneOf(body, "fuel", ["petrol", "diesel", "cng", "electric", "hybrid"] as const),
      odometerKm: int(body, "odometerKm", 0, MAX_ODOMETER_KM),
      fuelLevel: oneOf(body, "fuelLevel", FUEL_LEVELS),
      complaints,
      checklist: parseChecklist(body.checklist),
      promisedAt: optInt(body, "promisedAt", 0),
    });
  });
}
