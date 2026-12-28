import { getDb } from "@/server/db/client";
import { BadRequest, handle, int, limitPublic, oneOf, readBody, str } from "@/server/http";
import { decideLine } from "@/server/store";

export async function POST(request: Request, { params }: { params: Promise<{ token: string; lineId: string }> }) {
  return handle(async () => {
    limitPublic(request, "pub-decide", 40);
    const { token, lineId } = await params;
    const body = await readBody(request);
    const decision = oneOf(body, "decision", ["approved", "declined"] as const);
    // What the page showed for this line. A page opened before this was asked for has to load again.
    if (typeof body.seen !== "object" || body.seen === null) throw new BadRequest("Reload this page to see the latest estimate, then decide");
    const seen = body.seen as Record<string, unknown>;
    return decideLine(await getDb(), token, lineId, decision, {
      description: str(seen, "description"),
      qty: int(seen, "qty"),
      gstRate: int(seen, "gstRate"),
      total: int(seen, "total"),
    });
  });
}
