import { getDb } from "@/server/db/client";
import { handle, limitPublic } from "@/server/http";
import { getPublicJob } from "@/server/store";

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  return handle(async () => {
    limitPublic(request, "pub-job", 60);
    return getPublicJob(await getDb(), (await params).token);
  });
}
