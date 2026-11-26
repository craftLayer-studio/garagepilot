import { BadRequest, handle, readBody, requireStaff } from "@/server/http";
import { assignJob, DESK } from "@/server/store";

const idOrNull = (v: unknown, key: string) => {
  if (v === undefined) return undefined;
  if (v === null || v === "") return null;
  if (typeof v !== "string" || v.length > 64) throw new BadRequest(`${key} is invalid`);
  return v;
};

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { db, ctx } = await requireStaff(DESK);
    const body = await readBody(request);
    return assignJob(db, ctx, (await params).id, { bayId: idOrNull(body.bayId, "bayId"), mechanicId: idOrNull(body.mechanicId, "mechanicId") });
  });
}
