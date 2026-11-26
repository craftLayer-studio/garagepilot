import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDb } from "@/server/db/client";
import { jobCards, jobPhotos } from "@/server/db/schema";
import { limitPublic, SESSION_COOKIE } from "@/server/http";
import { readPhoto } from "@/server/media";
import { readSession, resolveStaff } from "@/server/store";

/** Serve an inspection photo to staff of the same garage, or to the customer holding the job token. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    limitPublic(request, "media", 120);
  } catch {
    return new Response("Too many requests", { status: 429 });
  }
  const db = await getDb();
  const { id } = await params;
  const [photo] = await db.select().from(jobPhotos).where(eq(jobPhotos.id, id));
  if (!photo) return new Response("Not found", { status: 404 });
  const token = new URL(request.url).searchParams.get("t");
  let allowed = false;
  if (token) {
    const [job] = await db.select({ id: jobCards.id }).from(jobCards).where(and(eq(jobCards.token, token), eq(jobCards.id, photo.jobId)));
    allowed = Boolean(job);
  } else {
    const staff = await resolveStaff(db, readSession((await cookies()).get(SESSION_COOKIE)?.value));
    allowed = staff?.orgId === photo.orgId;
  }
  if (!allowed) return new Response("Not found", { status: 404 });
  try {
    const buf = await readPhoto(photo.path);
    return new Response(new Uint8Array(buf), {
      headers: { "Content-Type": photo.mime, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
