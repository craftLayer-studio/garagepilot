import { parseChecklist } from "@/domain";
import { handle, optStr, readBody, requireStaff, strList } from "@/server/http";
import { getJob, updateJob } from "@/server/store";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  return handle(async () => {
    const { db, ctx } = await requireStaff();
    return getJob(db, ctx, (await params).id);
  });
}

export async function PATCH(request: Request, { params }: Ctx) {
  return handle(async () => {
    const { db, ctx } = await requireStaff();
    const body = await readBody(request);
    return updateJob(db, ctx, (await params).id, {
      checklist: body.checklist ? parseChecklist(body.checklist) : undefined,
      notes: optStr(body, "notes", 2000),
      complaints: body.complaints ? strList(body, "complaints", 10, 300) : undefined,
    });
  });
}
