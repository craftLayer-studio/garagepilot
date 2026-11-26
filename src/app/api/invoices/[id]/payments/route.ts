import { handle, oneOf, optStr, readBody, requireStaff, rupeesToPaise } from "@/server/http";
import { DESK, PAYMENT_MODES, recordPayment } from "@/server/store";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { db, ctx } = await requireStaff(DESK);
    const body = await readBody(request);
    return recordPayment(db, ctx, (await params).id, {
      mode: oneOf(body, "mode", PAYMENT_MODES),
      amount: rupeesToPaise(body, "amount"),
      reference: optStr(body, "reference", 60),
    });
  });
}
