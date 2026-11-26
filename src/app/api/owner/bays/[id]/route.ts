import { handle, requireStaff } from "@/server/http";
import { OWNER, removeBay } from "@/server/store";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { db, ctx } = await requireStaff(OWNER);
    return removeBay(db, ctx, (await params).id);
  });
}
