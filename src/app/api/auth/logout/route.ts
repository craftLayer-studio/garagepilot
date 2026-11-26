import { cookies } from "next/headers";
import { handle, SESSION_COOKIE } from "@/server/http";

export async function POST() {
  return handle(async () => {
    (await cookies()).delete(SESSION_COOKIE);
    return { ok: true };
  });
}
