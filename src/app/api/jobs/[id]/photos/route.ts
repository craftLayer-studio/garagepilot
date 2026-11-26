import { BadRequest, handle, requireStaff } from "@/server/http";
import { MAX_PHOTO_BYTES, savePhoto } from "@/server/media";
import { addPhoto, StoreError } from "@/server/store";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { db, ctx } = await requireStaff();
    const len = Number(request.headers.get("content-length") ?? 0);
    if (len > MAX_PHOTO_BYTES + 64_000) throw new StoreError(413, "Photo must be 5 MB or smaller");
    const form = await request.formData();
    const file = form.get("photo");
    if (!(file instanceof File)) throw new BadRequest("Attach a photo");
    const caption = String(form.get("caption") ?? "").slice(0, 120);
    const saved = await savePhoto(ctx.orgId, file);
    return addPhoto(db, ctx, (await params).id, { ...saved, caption });
  });
}
