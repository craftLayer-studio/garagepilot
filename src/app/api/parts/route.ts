import { parseQty } from "@/domain";
import { BadRequest, handle, int, optStr, readBody, requireStaff, rupeesToPaise, str } from "@/server/http";
import { createPart, listMovements, listParts } from "@/server/store";

export async function GET() {
  return handle(async () => {
    const { db, ctx } = await requireStaff();
    return { now: Date.now(), parts: await listParts(db, ctx), movements: await listMovements(db, ctx) };
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const { db, ctx } = await requireStaff();
    const body = await readBody(request);
    const reorder = parseQty(typeof body.reorderLevel === "number" ? body.reorderLevel : NaN);
    if (!reorder) throw new BadRequest("Reorder level must be more than 0");
    return createPart(db, ctx, {
      name: str(body, "name", 80),
      brand: optStr(body, "brand", 40) ?? "",
      sku: optStr(body, "sku", 40) ?? "",
      hsn: str(body, "hsn", 8),
      gstRate: int(body, "gstRate", 0, 40),
      unit: optStr(body, "unit", 10) ?? "pc",
      unitCost: rupeesToPaise(body, "unitCost"),
      sellPrice: rupeesToPaise(body, "sellPrice"),
      reorderLevel: reorder,
    });
  });
}
