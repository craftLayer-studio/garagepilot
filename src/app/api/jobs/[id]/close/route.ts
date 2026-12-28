import { handle, readBody, requireStaff, str } from "@/server/http";
import { DESK, handOverWithoutBill } from "@/server/store";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { db, ctx } = await requireStaff(DESK);
    const body = await readBody(request);
    return handOverWithoutBill(db, ctx, (await params).id, str(body, "reason", 200));
  });
}
