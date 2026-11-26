import { normalizeIndianPhone } from "@/domain";
import { getDb } from "@/server/db/client";
import { BadRequest, handle, limitPublic, readBody, str } from "@/server/http";
import { requestOtp } from "@/server/store";

export async function POST(request: Request) {
  return handle(async () => {
    limitPublic(request, "otp", 10);
    const body = await readBody(request);
    const phone = normalizeIndianPhone(str(body, "phone", 20));
    if (!phone) throw new BadRequest("Enter a 10-digit Indian mobile number");
    return requestOtp(await getDb(), phone);
  });
}
