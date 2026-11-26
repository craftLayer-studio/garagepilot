import { handle, readBody, requireStaff, str } from "@/server/http";
import { addTask, DESK } from "@/server/store";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { db, ctx } = await requireStaff(DESK);
    const body = await readBody(request);
    return addTask(db, ctx, (await params).id, { title: str(body, "title", 120), mechanicId: str(body, "mechanicId", 64) });
  });
}
