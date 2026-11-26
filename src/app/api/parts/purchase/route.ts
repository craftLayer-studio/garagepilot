import { parseQty } from "@/domain";
import { BadRequest, handle, optStr, readBody, requireStaff, rupeesToPaise, str } from "@/server/http";
import { recordPurchase } from "@/server/store";

export async function POST(request: Request) {
  return handle(async () => {
    const { db, ctx } = await requireStaff();
    const body = await readBody(request);
    const qty = parseQty(typeof body.qty === "number" ? body.qty : NaN);
    if (!qty) throw new BadRequest("Quantity must be more than 0");
    return recordPurchase(db, ctx, {
      partId: str(body, "partId", 64),
      qty,
      unitCost: rupeesToPaise(body, "unitCost"),
      supplier: str(body, "supplier", 80),
      reference: optStr(body, "reference", 40) ?? "",
    });
  });
}
