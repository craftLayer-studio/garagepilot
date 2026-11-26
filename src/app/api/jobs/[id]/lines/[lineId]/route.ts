import { handle, requireStaff } from "@/server/http";
import { DESK, removeLine } from "@/server/store";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; lineId: string }> }) {
  return handle(async () => {
    const { db, ctx } = await requireStaff(DESK);
    const { id, lineId } = await params;
    return removeLine(db, ctx, id, lineId);
  });
}
