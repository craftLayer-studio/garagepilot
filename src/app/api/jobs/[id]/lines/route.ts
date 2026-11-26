import { parseQty } from "@/domain";
import { BadRequest, handle, int, oneOf, readBody, requireStaff, rupeesToPaise, str } from "@/server/http";
import { addLine, DESK } from "@/server/store";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { db, ctx } = await requireStaff(DESK);
    const body = await readBody(request);
    const kind = oneOf(body, "kind", ["part", "labour"] as const);
    const qty = parseQty(typeof body.qty === "number" || typeof body.qty === "string" ? body.qty : NaN);
    if (!qty) throw new BadRequest("Quantity must be more than 0, up to two decimals");
    const id = (await params).id;
    if (kind === "part") {
      return addLine(db, ctx, id, {
        kind,
        partId: str(body, "partId", 64),
        qty,
        unitPrice: body.unitPrice === undefined || body.unitPrice === null ? undefined : rupeesToPaise(body, "unitPrice"),
      });
    }
    return addLine(db, ctx, id, {
      kind,
      description: str(body, "description", 120),
      qty,
      unitPrice: rupeesToPaise(body, "unitPrice"),
      gstRate: body.gstRate === undefined ? undefined : int(body, "gstRate", 0, 40),
    });
  });
}
