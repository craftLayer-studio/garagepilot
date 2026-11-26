import { handle, readBody, requireStaff, str } from "@/server/http";
import { addBay, OWNER } from "@/server/store";

export async function POST(request: Request) {
  return handle(async () => {
    const { db, ctx } = await requireStaff(OWNER);
    return addBay(db, ctx, str(await readBody(request), "name", 30));
  });
}
