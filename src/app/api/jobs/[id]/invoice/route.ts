import { handle, requireStaff } from "@/server/http";
import { createInvoice, DESK } from "@/server/store";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { db, ctx } = await requireStaff(DESK);
    return createInvoice(db, ctx, (await params).id);
  });
}
