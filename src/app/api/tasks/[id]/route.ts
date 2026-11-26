import { handle, oneOf, readBody, requireStaff } from "@/server/http";
import { updateTask } from "@/server/store";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { db, ctx } = await requireStaff();
    const body = await readBody(request);
    return updateTask(db, ctx, (await params).id, oneOf(body, "status", ["todo", "doing", "done"] as const));
  });
}
