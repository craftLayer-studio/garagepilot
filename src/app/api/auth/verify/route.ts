import { cookies } from "next/headers";
import { normalizeIndianPhone } from "@/domain";
import { getDb } from "@/server/db/client";
import { BadRequest, handle, limitPublic, readBody, SESSION_COOKIE, str } from "@/server/http";
import { appUrl } from "@/server/env";
import { SESSION_TTL_MS, signSession, verifyOtp } from "@/server/store";

export async function POST(request: Request) {
  return handle(async () => {
    limitPublic(request, "verify", 20);
    const body = await readBody(request);
    const phone = normalizeIndianPhone(str(body, "phone", 20));
    const code = str(body, "code", 6);
    if (!phone || !/^\d{6}$/.test(code)) throw new BadRequest("Enter the 6-digit code");
    const ctx = await verifyOtp(await getDb(), phone, code);
    const jar = await cookies();
    jar.set(SESSION_COOKIE, signSession(ctx), {
      httpOnly: true,
      sameSite: "lax",
      secure: appUrl().startsWith("https://"),
      path: "/",
      maxAge: SESSION_TTL_MS / 1000,
    });
    return { ok: true, role: ctx.role, name: ctx.name, next: ctx.role === "owner" ? "/owner" : "/app" };
  });
}
