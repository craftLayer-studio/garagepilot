import { normalizeIndianPhone, normalizeRegNo } from "@/domain";
import { getDb } from "@/server/db/client";
import { BadRequest, bool, handle, limitPublic, optStr, readBody, str } from "@/server/http";
import { createBooking } from "@/server/store";

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    limitPublic(request, "pub-booking", 8);
    const body = await readBody(request);
    const phone = normalizeIndianPhone(str(body, "phone", 20));
    if (!phone) throw new BadRequest("Enter a valid 10-digit mobile number");
    const regNo = normalizeRegNo(str(body, "regNo", 20));
    if (!regNo) throw new BadRequest("Registration number looks wrong (for example MH12AB1234)");
    const date = str(body, "preferredDate", 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequest("Pick a date");
    const consent = typeof body.consent === "object" && body.consent ? (body.consent as Record<string, unknown>) : {};
    return createBooking(await getDb(), (await params).slug, {
      phone,
      name: str(body, "name", 80),
      regNo,
      preferredDate: date,
      note: optStr(body, "note", 300) ?? "",
      consent: { service_updates: bool(consent, "service_updates") ?? false, marketing: bool(consent, "marketing") ?? false },
      dueId: optStr(body, "dueId", 64),
      campaignToken: optStr(body, "campaignToken", 64),
    });
  });
}
