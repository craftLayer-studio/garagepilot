import { getDb } from "@/server/db/client";
import { handle, limitPublic, oneOf, readBody } from "@/server/http";
import { decideLine } from "@/server/store";

export async function POST(request: Request, { params }: { params: Promise<{ token: string; lineId: string }> }) {
  return handle(async () => {
    limitPublic(request, "pub-decide", 40);
    const { token, lineId } = await params;
    const body = await readBody(request);
    return decideLine(await getDb(), token, lineId, oneOf(body, "decision", ["approved", "declined"] as const));
  });
}
