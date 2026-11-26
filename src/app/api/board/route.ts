import { handle, requireStaff } from "@/server/http";
import { listBoard } from "@/server/store";

export async function GET() {
  return handle(async () => {
    const { db, ctx } = await requireStaff();
    return listBoard(db, ctx);
  });
}
