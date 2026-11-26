import { JOB_STAGES } from "@/domain";
import { handle, oneOf, readBody, requireStaff } from "@/server/http";
import { moveStage } from "@/server/store";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { db, ctx } = await requireStaff();
    const body = await readBody(request);
    return moveStage(db, ctx, (await params).id, oneOf(body, "to", JOB_STAGES));
  });
}
