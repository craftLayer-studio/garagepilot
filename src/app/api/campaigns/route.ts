import { handle, readBody, requireStaff, str } from "@/server/http";
import { OWNER, sendOffer } from "@/server/store";

export async function POST(request: Request) {
  return handle(async () => {
    const { db, ctx } = await requireStaff(OWNER);
    const body = await readBody(request);
    return sendOffer(db, ctx, { title: str(body, "title", 80), body: str(body, "body", 300) });
  });
}
