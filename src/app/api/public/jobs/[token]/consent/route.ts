import { getDb } from "@/server/db/client";
import { bool, handle, limitPublic, readBody } from "@/server/http";
import { setConsentByToken } from "@/server/store";

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  return handle(async () => {
    limitPublic(request, "pub-consent", 20);
    const body = await readBody(request);
    return setConsentByToken(await getDb(), (await params).token, {
      service_updates: bool(body, "service_updates"),
      marketing: bool(body, "marketing"),
    });
  });
}
